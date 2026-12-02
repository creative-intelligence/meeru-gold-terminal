"""Meraj strategy engine - the single source of truth for setups (server side only).

Pipeline (every rule below comes from the verified Meraj playbook):
  0. Gates:   data fresh, market open, Friday cut-off, USD red/orange news firewall, discipline (psychology) guard
  1. Bias:    4H + 1H structure must agree (never counter-trend, never neutral)
  2. Zones:   4H/1H order blocks / FVG / S&R; setup is graded A+ / A / B (B = "risky" = half lot)
  3. Entry:   (a) range-edge: liquidity SWEEP of the zone, then a CLOSED 5m candle back beyond the zone
              (b) range-break + RETEST: a closed 15m candle outside the range, retest of the broken level,
                  5m candle closes back in trade direction (buys are only taken on a retest)
  4. Risk:    SL beyond the sweep, TP1 = 50-100 pip scalp (book 50%), TP2 = next structure, RR >= 1.5
  5. Time:    outside kill zones only A+ setups; quiet hours / weekends / late Friday = no new trades
"""
from typing import Dict, Any, List, Optional
import asyncio
import logging
import time
from datetime import datetime, timedelta

from .config import settings
from .live_market import live_market
from .news_engine import news_engine
from .htf_engine import htf_engine
from .range_engine import range_engine
from .confirmation_engine import confirmation_engine, CandleData
from .trade_manager import trade_manager
from .clock import now_utc, now_pkt, is_replay, PKT_TZ
from . import meraj_rules as rules
from . import discipline as discipline_guard
from . import meraj_range
from .confluence import score_setup

logger = logging.getLogger(__name__)

RELOAD_WINDOW_MIN = 90
MIN_RR = 1.5
STALE_QUOTE_SEC = 45.0
STALE_CANDLE_MIN = 20


def _is_reload(direction: str, history: Optional[List[Dict[str, Any]]] = None) -> bool:
    """Meraj half-size re-entry rule: after a WIN or BREAK_EVEN exit, same-direction re-entry is allowed for ~90 min,
    at HALF lot, only after a fresh liquidity sweep + confirmation candle."""
    try:
        hist = trade_manager.trade_history if history is None else history
        last = hist[-1] if hist else None
        if not last or last.get("direction") != direction or last.get("outcome") not in ("WIN", "BREAK_EVEN"):
            return False
        exit_dt = datetime.strptime(str(last["exit_time"]).replace(" PKT", ""), "%Y-%m-%d %H:%M").replace(tzinfo=PKT_TZ)
        return (now_pkt() - exit_dt) <= timedelta(minutes=RELOAD_WINDOW_MIN)
    except Exception:
        return False


def _next_target(direction: str, entry: float, key_points: List[Any], extra: List[float], fallback_span: float) -> float:
    """Next structural target at least 5 points (50 pips) away from entry, in trade direction."""
    if direction == "SELL":
        cands = sorted([p for p in extra + [kp.price for kp in key_points] if p <= entry - 5.0], reverse=True)
        return round(cands[0], 2) if cands else round(entry - max(fallback_span * 0.80, 10.0), 2)
    cands = sorted([p for p in extra + [kp.price for kp in key_points] if p >= entry + 5.0])
    return round(cands[0], 2) if cands else round(entry + max(fallback_span * 0.80, 10.0), 2)


class MeirajStrategyEngine:

    @classmethod
    async def evaluate_live_setup(cls, price_override: Optional[float] = None) -> Dict[str, Any]:
        news = await news_engine.fetch_calendar()
        return await asyncio.to_thread(cls._evaluate_sync, price_override, news)

    @classmethod
    def _evaluate_sync(cls, price_override: Optional[float], news: Any, history: Optional[List[Dict[str, Any]]] = None,
                       has_active_trade: Optional[bool] = None) -> Dict[str, Any]:
        hist = trade_manager.trade_history if history is None else history
        active_flag = bool(trade_manager.active_trades) if has_active_trade is None else has_active_trade

        live_px = price_override if price_override is not None else live_market.get_live_price()
        ranges = range_engine.calculate_mtf_ranges(current_price=live_px)
        htf = htf_engine.calculate_htf_matrix(live_px)

        candles_4h = live_market.get_intraday_candles("4h", limit=14)
        candles_1h = live_market.get_intraday_candles("1h", limit=16)
        candles_30m = live_market.get_intraday_candles("30m", limit=16)
        candles_15m = live_market.get_intraday_candles("15m", limit=16)
        candles_5m = live_market.get_intraday_candles("5m", limit=18)

        h4_info = htf_engine.compute_dynamic_mss_bias(candles_4h, live_px)
        h1_info = htf_engine.compute_dynamic_mss_bias(candles_1h, live_px)
        m30_info = htf_engine.compute_dynamic_mss_bias(candles_30m, live_px)
        m15_info = htf_engine.compute_dynamic_mss_bias(candles_15m, live_px)
        m5_info = htf_engine.compute_dynamic_mss_bias(candles_5m, live_px)

        h4_bias = htf.h4_trend if htf.h4_trend in ["BEARISH", "BULLISH"] else h4_info["bias"]
        if h4_info["bias"] != h4_bias:
            h4_info = {"bias": h4_bias, "tag": h4_bias, "reason": htf.authenticity_verdict}

        ltf = ranges.ltf_range
        m5_int = ranges.internal_5m_range
        range_top, range_bottom, range_eq = ltf.range_top, ltf.range_bottom, ltf.equilibrium_50
        wick_high, wick_low = ltf.wick_high_bsl, ltf.wick_low_ssl

        use_int = bool(m5_int and (m5_int.range_top - m5_int.range_bottom) >= 5.0 and live_px >= m5_int.range_bottom - 3.0)
        eff_bottom = m5_int.range_bottom if use_int else range_bottom
        eff_top = m5_int.range_top if use_int else range_top
        eff_span = max(eff_top - eff_bottom, 3.0)

        blank = {"open": live_px, "high": live_px, "low": live_px, "close": live_px, "volume": 0.0, "time_ms": 0}
        c5_closed_1 = candles_5m[-2] if candles_5m and len(candles_5m) >= 2 else blank
        c5_forming = candles_5m[-1] if candles_5m else c5_closed_1
        c_eval_1 = confirmation_engine.evaluate_candle(
            CandleData(open=c5_closed_1["open"], high=c5_closed_1["high"], low=c5_closed_1["low"], close=c5_closed_1["close"], volume=c5_closed_1.get("volume", 0.0))
        )

        recent_5m_slice = candles_5m[-4:-1] if candles_5m and len(candles_5m) >= 4 else [c5_closed_1]
        recent_5m_low = min(c["low"] for c in recent_5m_slice)
        recent_5m_high = max(c["high"] for c in recent_5m_slice)
        prior_5m_window = candles_5m[-8:-2] if candles_5m and len(candles_5m) >= 8 else recent_5m_slice
        prior_5m_low = min(c["low"] for c in prior_5m_window)
        prior_5m_high = max(c["high"] for c in prior_5m_window)

        # ---------------- gates ----------------
        t_utc, t_pkt = now_utc(), now_pkt()
        session = rules.session_info(t_pkt)
        mkt_open = rules.market_open(t_utc)
        fri_block = rules.friday_entry_blocked(t_pkt, settings.FRIDAY_LAST_ENTRY_PKT_HOUR)
        data_ok, data_note = True, "OK"
        if not (candles_5m and candles_4h and candles_1h and live_px > 0):
            data_ok, data_note = False, "No candle data"
        elif not is_replay() and mkt_open:
            qa = time.time() - live_market.last_good_quote_ts if live_market.last_good_quote_ts else None
            candle_age_min = (time.time() * 1000 - c5_forming.get("time_ms", 0)) / 60000.0 if c5_forming.get("time_ms") else 0
            if qa is not None and qa > STALE_QUOTE_SEC:
                data_ok, data_note = False, f"Price feed stale ({int(qa)}s old)"
            elif candle_age_min > STALE_CANDLE_MIN:
                data_ok, data_note = False, f"Candle feed stale ({int(candle_age_min)} min old)"

        guard = discipline_guard.evaluate(t_pkt, hist, active_flag)
        news_ok = not news.is_lockout_active
        htf_aligned = h4_bias in ("BULLISH", "BEARISH") and h4_bias == h1_info["bias"]
        direction = "SELL" if h4_bias == "BEARISH" else "BUY"
        is_reload = _is_reload(direction, hist)

        blockers: List[str] = []
        if not data_ok:
            blockers.append(f"DATA_GUARD: {data_note} - signals paused")
        if not mkt_open:
            blockers.append("MARKET_CLOSED: gold is closed (weekend)")
        if fri_block:
            blockers.append(f"FRIDAY_CUTOFF: no new entries after {settings.FRIDAY_LAST_ENTRY_PKT_HOUR}:00 PKT on Friday")
        if not news_ok:
            blockers.append(news.lockout_reason)
        if not htf_aligned:
            blockers.append(f"HTF_MISMATCH: 4H is {h4_bias} while 1H is {h1_info['bias']} - wait until both agree")
        blockers.extend(guard["reasons"])

        premium_zone_min = round(eff_bottom + (eff_span * 0.65), 2)
        discount_zone_max = round(eff_bottom + (eff_span * 0.35), 2)
        entry = round(live_px, 2)

        sell_poi_cands = [
            kp for kp in ranges.key_points
            if kp.kind in ["OB_SUPPLY", "HB_SUPPLY", "FVG_SUPPLY", "MAJOR_RESISTANCE", "SR_FLIP"]
            and (kp.zone_low - 1.5) <= recent_5m_high <= (kp.zone_high + 3.5) and live_px >= kp.zone_low - 3.5
        ]
        sell_poi_cands.sort(key=lambda x: (getattr(x, "priority_rank", 1), 1 if x.status == "FRESH" else 0), reverse=True)
        nearby_sell_poi = sell_poi_cands[0] if sell_poi_cands else None
        buy_poi_cands = [
            kp for kp in ranges.key_points
            if kp.kind in ["OB_DEMAND", "HB_DEMAND", "FVG_DEMAND", "MAJOR_SUPPORT", "SR_FLIP"]
            and (kp.zone_low - 3.5) <= recent_5m_low <= (kp.zone_high + 1.5) and live_px <= kp.zone_high + 3.5
        ]
        buy_poi_cands.sort(key=lambda x: (getattr(x, "priority_rank", 1), 1 if x.status == "FRESH" else 0), reverse=True)
        nearby_buy_poi = buy_poi_cands[0] if buy_poi_cands else None

        poi_ssl_swept = nearby_buy_poi is not None and (recent_5m_low <= nearby_buy_poi.zone_high + 0.50 or recent_5m_low <= prior_5m_low + 0.50)
        poi_bsl_swept = nearby_sell_poi is not None and (recent_5m_high >= nearby_sell_poi.zone_low - 0.50 or recent_5m_high >= prior_5m_high - 0.50)
        ssl_swept = recent_5m_low <= eff_bottom + 0.50 or recent_5m_low <= range_bottom + 0.50 or poi_ssl_swept
        bsl_swept = recent_5m_high >= eff_top - 0.50 or recent_5m_high >= range_top - 0.50 or poi_bsl_swept

        closed_15m = candles_15m[:-1] if len(candles_15m) > 1 else candles_15m
        brk = rules.detect_range_break(closed_15m, range_top, range_bottom)

        _rng15 = [c['high'] - c['low'] for c in closed_15m[-14:]]
        atr_early = (sum(_rng15) / len(_rng15)) if _rng15 else 0.0
        cand: Optional[Dict[str, Any]] = None
        waiting_reason = ""
        poi = nearby_sell_poi if direction == "SELL" else nearby_buy_poi

        if settings.RANGE_V2:
            # Literal Meraj range trading: validated range (15m/30m/1H closes), edge-to-edge with the bias, sweep + closed 5m
            # confirmation, or break + retest; SL beyond the range, TP = opposite edge / next 1H-4H level.
            c15_all = live_market.get_intraday_candles("15m", limit=100)
            c30_all = live_market.get_intraday_candles("30m", limit=60)
            c1h_all = live_market.get_intraday_candles("1h", limit=40)
            lv = (
                [kp.price for kp in ranges.key_points]
                + [kp.zone_high for kp in ranges.key_points]
                + [kp.zone_low for kp in ranges.key_points]
                + [ranges.htf_range.range_top, ranges.htf_range.range_bottom, ranges.htf_range.wick_high_bsl, ranges.htf_range.wick_low_ssl, eff_top, eff_bottom]
            )
            if settings.WICK_LEVELS:   # Meraj uses prior wick highs/lows (1H) as liquidity/reaction levels
                lv += [c["high"] for c in c1h_all[-40:-1]] + [c["low"] for c in c1h_all[-40:-1]]
            # POI = HTF levels only (OB/HB zones, S/R, HTF range edges and wicks). The LTF range's own edges are NOT POI,
            # otherwise the POI check always passes against itself.
            # Meraj: an OB / HB reacts ONCE - after its first tap it is only a caution, not a POI. FVGs and S/R levels can be
            # respected many times on the HTF, so they stay valid after tests.
            _poi_pts = [kp for kp in ranges.key_points
                        if not (kp.kind.startswith("OB_") or kp.kind.startswith("HB_")) or kp.status == "FRESH"]
            poi_lv = (
                [kp.price for kp in _poi_pts]
                + [kp.zone_high for kp in _poi_pts]
                + [kp.zone_low for kp in _poi_pts]
                + [ranges.htf_range.range_top, ranges.htf_range.range_bottom, ranges.htf_range.wick_high_bsl, ranges.htf_range.wick_low_ssl]
            )
            v2 = meraj_range.evaluate(direction, c15_all[:-1], c30_all[:-1], c1h_all[:-1], candles_5m, lv, live_px, poi_levels=poi_lv)
            # Meraj: one broken range = at most 1 scalp + 1 half-size re-entry. Count trades already taken on the same range.
            if v2["cand"] and v2["cand"].get("mode") == "RANGE_BREAK_RETEST":
                import re as _re
                _m = _re.search(r"Broken range (?:top|bottom) [\d.]+", v2["cand"].get("tag", ""))
                if _m:
                    _key = _m.group(0)
                    _names = [str(t.get("setup_name", "")) for t in (hist or [])]
                    _act = trade_manager.active_trades or []
                    _act = list(_act.values()) if isinstance(_act, dict) else list(_act)
                    _names += [str(getattr(t, "setup_name", "") or (t.get("setup_name", "") if isinstance(t, dict) else "")) for t in _act]
                    if sum(1 for n in _names if _key in n) >= 2:
                        v2 = {"cand": None, "why": f"{_key}: already traded twice (scalp + half re-entry) - Meraj: no third entry on the same range."}
            if v2["cand"]:
                cand = dict(v2["cand"])
                cand["poi"] = nearby_sell_poi if direction == "SELL" else nearby_buy_poi
                raw_sl = float(cand["sl"])
                # Meraj: SL stays beyond the sweep wick. Never move it INSIDE the wick (that is what the old clamp did).
                # If the wick stop is further than SL_MAX_PIPS the setup is not Meraj-sized -> no trade.
                # Only a too-tight wick stop (< 35 pips, spread-bait) is widened to the minimum.
                if direction == "SELL":
                    sl = round(max(raw_sl, entry + 3.5), 2)
                else:
                    sl = round(min(raw_sl, entry - 3.5), 2)
                sl_too_far = abs(sl - entry) * 10 > settings.SL_MAX_PIPS
                tp2 = round(cand["tp2"], 2)
                dist = abs(entry - tp2)
                tp1 = round(entry - min(max(dist * 0.45, 5.0), 10.0, dist), 2) if direction == "SELL" else round(entry + min(max(dist * 0.45, 5.0), 10.0, dist), 2)
                be_trigger = round(entry - 5.0, 2) if direction == "SELL" else round(entry + 5.0, 2)
                risk_pts = (sl - entry) if direction == "SELL" else (entry - sl)
                reward_pts = (entry - tp2) if direction == "SELL" else (tp2 - entry)
                geometry_ok = reward_pts >= 4.0 and 3.5 <= risk_pts <= 15.0 and reward_pts >= risk_pts * 1.2 and not sl_too_far
                if sl_too_far:
                    waiting_reason = f"Sweep-wick stop {abs(sl - entry) * 10:.0f} pips away (> {settings.SL_MAX_PIPS:.0f}): not a Meraj-sized trade, no entry."
            else:
                # No confirmed setup: show an INDICATIVE plan from the range (wick-based SL beyond the range, TP at the opposite edge),
                # never a fixed-pip placeholder. geometry_ok stays False, so nothing is traded from these numbers.
                _rng = ranges.htf_range if ranges and getattr(ranges, "htf_range", None) else None
                _top = float(getattr(_rng, "range_top", eff_top)) if _rng else eff_top
                _bot = float(getattr(_rng, "range_bottom", eff_bottom)) if _rng else eff_bottom
                _wick_hi = max([c["high"] for c in candles_5m[-40:]] + [_top]) if candles_5m else _top
                _wick_lo = min([c["low"] for c in candles_5m[-40:]] + [_bot]) if candles_5m else _bot
                if direction == "SELL":
                    sl = round(max(_wick_hi, _top) + 1.0, 2)
                    tp2 = round(_bot, 2)
                    tp1 = round(entry - min(max((entry - tp2) * 0.45, 5.0), 10.0, max(entry - tp2, 0.0)), 2)
                else:
                    sl = round(min(_wick_lo, _bot) - 1.0, 2)
                    tp2 = round(_top, 2)
                    tp1 = round(entry + min(max((tp2 - entry) * 0.45, 5.0), 10.0, max(tp2 - entry, 0.0)), 2)
                be_trigger = round(entry - 5.0, 2) if direction == "SELL" else round(entry + 5.0, 2)
                geometry_ok = False
                if htf_aligned and not blockers:
                    waiting_reason = v2["why"]
        elif direction == "SELL":
            down_extra = [eff_bottom, ranges.htf_range.range_bottom]
            in_edge = live_px >= premium_zone_min or recent_5m_high >= eff_top - 1.0 or nearby_sell_poi is not None
            ref = nearby_sell_poi.zone_low if nearby_sell_poi else eff_top
            bear = c5_closed_1["close"] < c5_closed_1["open"]
            edge_confirm = bear and c5_closed_1["close"] <= ref and (not settings.CONFIRM_15M or (bool(closed_15m) and closed_15m[-1]["close"] < closed_15m[-1]["open"] and closed_15m[-1]["close"] <= ref))
            retest_ok = brk == "DOWN" and range_bottom - 1.0 <= recent_5m_high <= range_bottom + 6.0
            retest_confirm = bear and c5_closed_1["close"] <= range_bottom and (not settings.CONFIRM_15M or (bool(closed_15m) and closed_15m[-1]["close"] < closed_15m[-1]["open"] and closed_15m[-1]["close"] <= range_bottom))
            sl_raw = max(recent_5m_high, c5_closed_1["high"]) + 1.80
            if in_edge and bsl_swept and edge_confirm:
                cand = {"mode": "RANGE_EDGE_SWEEP", "mode_tag": "RANGE_TOP_SHORT", "poi": nearby_sell_poi,
                        "tag": nearby_sell_poi.label if nearby_sell_poi else "Range Top Supply",
                        "sweep": f"BSL swept at {recent_5m_high:.2f}"}
            elif retest_ok and retest_confirm:
                cand = {"mode": "RANGE_BREAK_RETEST", "mode_tag": "BREAKDOWN_RETEST_SHORT", "poi": nearby_sell_poi,
                        "tag": f"Broken range bottom {range_bottom:.2f} (retest)", "sweep": f"Retest high {recent_5m_high:.2f} rejected"}
            if cand:
                sl = round(max(min(sl_raw, entry + 6.00), entry + 2.0), 2)
                if settings.SL_ATR_MIN > 0:
                    sl = round(max(sl, entry + settings.SL_ATR_MIN * atr_early), 2)
                tp2 = _next_target("SELL", entry, ranges.key_points, down_extra, eff_span)
                tp1 = round(entry - min(max((entry - tp2) * 0.45, 5.0), 10.0, entry - tp2), 2)
                be_trigger = round(entry - 5.0, 2)
                geometry_ok = entry - tp2 >= 4.0
            else:
                sl = round(min(max(wick_high, eff_top) + 2.00, eff_top + 6.00), 2)
                tp2 = _next_target("SELL", entry, ranges.key_points, down_extra, eff_span)
                tp1 = round(entry - min(max((entry - tp2) * 0.45, 5.0), 10.0, entry - tp2), 2)
                be_trigger = round(entry - 5.0, 2)
                geometry_ok = False
                if htf_aligned and not blockers:
                    if not in_edge and brk != "DOWN":
                        waiting_reason = (f"4H & 1H BEARISH (buys blocked). Price {live_px:.2f}: wait for a pull-up to Range Top {eff_top:.2f} / "
                                          f"Premium {premium_zone_min:.2f}+ and a 5M rejection - or a range break + retest.")
                    elif bsl_swept and c5_forming["close"] < c5_forming["open"]:
                        waiting_reason = f"Supply swept near {recent_5m_high:.2f}; the live 5M candle is bearish - waiting for it to CLOSE below the zone."
                    elif brk == "DOWN":
                        waiting_reason = f"Range broken down. Waiting for a retest of {range_bottom:.2f} and a 5M close back below it (no chasing)."
                    else:
                        waiting_reason = f"Price at {nearby_sell_poi.label if nearby_sell_poi else 'upper supply edge'}: waiting for BSL sweep + closed 5M bearish rejection."
        else:
            up_extra = [eff_top, ranges.htf_range.range_top]
            in_edge = live_px <= discount_zone_max or recent_5m_low <= eff_bottom + 1.0 or nearby_buy_poi is not None
            ref = nearby_buy_poi.zone_high if nearby_buy_poi else eff_bottom
            bull = c5_closed_1["close"] > c5_closed_1["open"]
            edge_confirm = bull and c5_closed_1["close"] >= ref and (not settings.CONFIRM_15M or (bool(closed_15m) and closed_15m[-1]["close"] > closed_15m[-1]["open"] and closed_15m[-1]["close"] >= ref))
            retest_ok = brk == "UP" and range_top - 6.0 <= recent_5m_low <= range_top + 1.0
            retest_confirm = bull and c5_closed_1["close"] >= range_top and (not settings.CONFIRM_15M or (bool(closed_15m) and closed_15m[-1]["close"] > closed_15m[-1]["open"] and closed_15m[-1]["close"] >= range_top))
            sl_raw = min(recent_5m_low, c5_closed_1["low"]) - 1.80
            if in_edge and ssl_swept and edge_confirm:
                cand = {"mode": "RANGE_EDGE_SWEEP", "mode_tag": "RANGE_BOTTOM_LONG", "poi": nearby_buy_poi,
                        "tag": nearby_buy_poi.label if nearby_buy_poi else "Range Bottom Demand",
                        "sweep": f"SSL swept at {recent_5m_low:.2f}"}
            elif retest_ok and retest_confirm:
                cand = {"mode": "RANGE_BREAK_RETEST", "mode_tag": "BREAKOUT_RETEST_LONG", "poi": nearby_buy_poi,
                        "tag": f"Broken range top {range_top:.2f} (retest)", "sweep": f"Retest low {recent_5m_low:.2f} held"}
            if cand:
                sl = round(min(max(sl_raw, entry - 6.00), entry - 2.0), 2)
                if settings.SL_ATR_MIN > 0:
                    sl = round(min(sl, entry - settings.SL_ATR_MIN * atr_early), 2)
                tp2 = _next_target("BUY", entry, ranges.key_points, up_extra, eff_span)
                tp1 = round(entry + min(max((tp2 - entry) * 0.45, 5.0), 10.0, tp2 - entry), 2)
                be_trigger = round(entry + 5.0, 2)
                geometry_ok = tp2 - entry >= 4.0
            else:
                sl = round(max(min(wick_low, eff_bottom) - 2.00, eff_bottom - 6.00), 2)
                tp2 = _next_target("BUY", entry, ranges.key_points, up_extra, eff_span)
                tp1 = round(entry + min(max((tp2 - entry) * 0.45, 5.0), 10.0, tp2 - entry), 2)
                be_trigger = round(entry + 5.0, 2)
                geometry_ok = False
                if htf_aligned and not blockers:
                    if not in_edge and brk != "UP":
                        waiting_reason = (f"4H & 1H BULLISH (sells blocked). Price {live_px:.2f} is extended - wait for a pullback to demand "
                                          f"({discount_zone_max:.2f} or lower) with a 5M bullish close. Buys after a breakout only on the RETEST.")
                    elif ssl_swept and c5_forming["close"] > c5_forming["open"]:
                        waiting_reason = f"SSL swept near {recent_5m_low:.2f}; the live 5M candle is bullish - waiting for it to CLOSE above the zone."
                    elif brk == "UP":
                        waiting_reason = f"Range broken up. Meraj: buy only on the RETEST of {range_top:.2f} with a 5M close back above it."
                    else:
                        waiting_reason = f"Price at {nearby_buy_poi.label if nearby_buy_poi else 'demand edge'}: waiting for SSL sweep + closed 5M bullish confirmation."

        # ---------------- grade, RR, time filters ----------------
        grade, grade_notes = rules.grade_poi(cand["poi"] if cand else poi, ranges.key_points, direction, htf_aligned=htf_aligned)
        risk_pips = round(abs(entry - sl) * 10, 1)
        tp1_pips = round(abs(entry - tp1) * 10, 1)
        tp2_pips = round(abs(entry - tp2) * 10, 1)
        rr = round(tp2_pips / max(risk_pips, 1.0), 2)
        rr_ratio = f"1 : {rr}"
        lot_size = rules.lot_for(grade, is_reload, len(hist), settings.BEGINNER_TRADE_COUNT)

        # ---------------- confluence score (independent reasons supporting this exact trade) ----------------
        score, score_reasons, score_pts, atr15 = 0, [], {}, 0.0
        if cand:
            cand["confirmation_candle"] = c_eval_1.candle_type
            cand["sweep"] = f"{cand.get('sweep', '')} | Candle: {c_eval_1.candle_type}".strip(" |")
            closed5 = candles_5m[:-1]
            rngs = [c["high"] - c["low"] for c in closed5[-21:-1]] or [0.0]
            avg_rng = sum(rngs) / max(len(rngs), 1)
            c15c = closed_15m[-14:-2] if len(closed_15m) >= 4 else closed_15m
            # 3rd-Tap Equal Highs -> Dump / 3rd-Tap Equal Lows -> Pump
            c15_prior = closed_15m[-24:-2] if len(closed_15m) >= 6 else closed_15m
            eqh_cluster = [c["high"] for c in c15_prior if abs(c["high"] - recent_5m_high) <= 2.2]
            eql_cluster = [c["low"] for c in c15_prior if abs(c["low"] - recent_5m_low) <= 2.2]
            triple_equal_tap = (len(eqh_cluster) >= 2) if direction == "SELL" else (len(eql_cluster) >= 2)
            ctx = {
                "m30_bias": m30_info.get("bias", ""), "m15_bias": m15_info.get("bias", ""),
                "grade": grade, "grade_notes": grade_notes,
                "htf_range_top": ranges.htf_range.range_top, "htf_range_bottom": ranges.htf_range.range_bottom,
                "daily_bias": htf.daily_bias, "weekly_bias": htf.weekly_bias,
                "pdh": htf.previous_day_high, "pdl": htf.previous_day_low, "pwh": htf.previous_week_high, "pwl": htf.previous_week_low,
                "swing_high_15m": max((c["high"] for c in c15c), default=0.0), "swing_low_15m": min((c["low"] for c in c15c), default=0.0),
                "sweep_extreme": recent_5m_high if direction == "SELL" else recent_5m_low,
                "rejection_wick": (("SHOOTING" in c_eval_1.candle_type) if direction == "SELL" else ("HAMMER" in c_eval_1.candle_type)),
                "triple_equal_tap": triple_equal_tap,
                "in_kill_zone": session["in_kill_zone"],
                "calm": (c5_closed_1["high"] - c5_closed_1["low"]) <= 2.5 * max(avg_rng, 0.01),
                "rr": rr,
            }
            score, score_reasons, score_pts = score_setup(direction, entry, ctx)
            _a = [c['high'] - c['low'] for c in closed_15m[-14:]]
            atr15 = round(sum(_a) / len(_a), 2) if _a else 0.0

        soft_reject = ""
        if cand:
            if cand["mode_tag"] in [m.strip() for m in settings.DISABLED_MODES.split(",") if m.strip()]:
                soft_reject = f"MODE_DISABLED: {cand['mode_tag']}"
            elif any(f.strip() not in score_pts for f in settings.REQUIRE_FACTORS.split(",") if f.strip()):
                soft_reject = "FACTOR_MISSING: a required confluence factor is absent"
            elif settings.MIN_SCORE > 0 and score < settings.MIN_SCORE:
                soft_reject = f"LOW_CONFLUENCE: score {score} is below the minimum {settings.MIN_SCORE}"
            elif rules.GRADE_ORDER[grade] < rules.GRADE_ORDER.get(settings.MIN_GRADE, 0):
                soft_reject = f"GRADE_TOO_LOW: {grade} is below the minimum {settings.MIN_GRADE}"
            elif settings.ALLOWED_SESSIONS.upper() != "ALL" and session["name"] not in [x.strip() for x in settings.ALLOWED_SESSIONS.split(",")]:
                soft_reject = f"SESSION_NOT_ALLOWED: {session['name']} is not in the allowed sessions"
            elif not session["in_kill_zone"] and not (grade == "A_PLUS" and getattr(cand["poi"] if cand else poi, "timeframe", "") == "4H"):
                soft_reject = "OFF_KILL_ZONE: outside London/NY kill zones only 4H A+ setups are allowed"
            elif session["name"] == "ASIAN_KZ" and grade == "B":
                soft_reject = "ASIAN_CHOP_FILTER: Grade B setups skipped in low-volume Asian session (only A / A+ allowed)"
            elif rr < settings.MIN_RR:
                soft_reject = f"POOR_RR: reward/risk {rr} is below {settings.MIN_RR}"
            elif not geometry_ok:
                soft_reject = "NO_ROOM: next structure is too close to entry"
            else:
                # News / Sharp Displacement Guard: skip abnormal news-like volatility spikes on 5M/15M
                closed5 = candles_5m[:-1]
                rngs = [c["high"] - c["low"] for c in closed5[-21:-1]] or [0.0]
                avg_rng = sum(rngs) / max(len(rngs), 1)
                max_recent_5m = max((c["high"] - c["low"] for c in closed5[-4:]), default=0.0)
                last_15m_rng = (closed_15m[-1]["high"] - closed_15m[-1]["low"]) if closed_15m else 0.0
                if max_recent_5m > 2.6 * max(avg_rng, 0.5) or (atr15 > 0 and last_15m_rng > 2.4 * atr15):
                    soft_reject = "SHARP_DISPLACEMENT_GUARD: possible news / extreme spike — waiting for normal market structure"

        has_trade = bool(cand) and not blockers and not soft_reject
        confluences: List[str] = []
        trade_mode, mode_label, setup_name = "WAITING_CONFLUENCE", "", f"Scanning {direction} Setup (4H {h4_bias} / 1H {h1_info['bias']})"
        if has_trade and cand:
            trade_mode = cand["mode_tag"]
            setup_name = f"Meiraj {grade.replace('_', '+')} {cand['tag']} {'Short' if direction == 'SELL' else 'Long'} (Target {tp2:.2f})"
            mode_label = f"{grade.replace('_', '+')} • 4H+1H {h4_bias} • {cand['mode'].replace('_', ' ').title()} ➔ TP1 ({tp1:.2f}) ➔ TP2 ({tp2:.2f})"
            confluences = [
                f"MTF Structure Aligned: 4H ({h4_info['tag']}) + 1H ({h1_info['tag']})",
                f"Grade {grade.replace('_', '+')}: " + "; ".join(grade_notes),
                f"{cand['sweep']} near {cand['tag']}",
                f"Closed 5M confirmation ({c5_closed_1['open']:.2f} ➔ {c5_closed_1['close']:.2f}) back beyond the zone",
                f"Session: {session['name']} • USD news clear • Discipline OK",
            ]
        elif blockers:
            mode_label = "NEWS TIME • NO TRADING" if not news_ok else "NO TRADE • " + blockers[0].split(":")[0]
            waiting_reason = blockers[0] if not news_ok else " | ".join(blockers)
        elif soft_reject:
            mode_label = "SETUP REJECTED • " + soft_reject.split(":")[0]
            waiting_reason = f"Setup found but skipped by Meraj rules - {soft_reject}"
        if not has_trade and not mode_label:
            mode_label = f"Wait for {direction} Edge / POI • Counter-Trend {'BUY' if direction == 'SELL' else 'SELL'} Blocked"

        poi_hit = poi
        edge_pass = (live_px >= premium_zone_min or nearby_sell_poi is not None) if direction == "SELL" else (live_px <= discount_zone_max or nearby_buy_poi is not None)
        sweep_pass = bsl_swept if direction == "SELL" else ssl_swept
        rule_checks = [
            {"rule": "1. USD News Firewall (Red/Orange)", "passed": news_ok, "detail": news.folder_state},
            {"rule": f"2. MTF Bias Aligned ({direction} Only)", "passed": htf_aligned, "detail": f"4H: {h4_info['tag']} | 1H: {h1_info['tag']}"},
            {"rule": f"3. POI / Edge + Sweep [{eff_bottom:.2f}–{eff_top:.2f}]", "passed": bool(cand) or (edge_pass and sweep_pass),
             "detail": f"Edge/POI: {poi_hit.label if poi_hit else ('YES' if edge_pass else 'MID/NO')} | Sweep: {'YES' if sweep_pass else 'NO'} | Break: {brk or 'none'}"},
            {"rule": "4. Closed 5M Confirmation", "passed": has_trade, "detail": f"Closed: {c5_closed_1['open']:.2f}➔{c5_closed_1['close']:.2f} | Live: {c5_forming['close']:.2f}"},
            {"rule": "5. Session / Market / Data", "passed": data_ok and mkt_open and not fri_block, "detail": f"{session['name']} | market {'OPEN' if mkt_open else 'CLOSED'} | data {data_note}"},
            {"rule": "6. Discipline (Psychology) Guard", "passed": guard["allowed"], "detail": (guard["reasons"][0] if guard["reasons"] else f"{guard['trades_today']} trades today • P&L ${guard['daily_pnl_usd']}")},
        ]

        if direction == "SELL":
            active_zone_str = f"{poi_hit.zone_low:.2f} — {poi_hit.zone_high:.2f} ({poi_hit.label})" if poi_hit else f"{eff_top:.2f} — {max(wick_high, eff_top):.2f} (SELL Supply Edge)"
        else:
            nearest = poi_hit or next((kp for kp in sorted(ranges.key_points, key=lambda x: x.price, reverse=True) if kp.price <= live_px), None)
            active_zone_str = f"{nearest.zone_low:.2f} — {nearest.zone_high:.2f} ({nearest.label})" if nearest else f"{min(wick_low, eff_bottom):.2f} — {eff_bottom:.2f} (BUY Demand Edge)"
        req_confirm = ("Sweep above the zone, then a CLOSED bearish 5M candle back below it" if direction == "SELL"
                       else "Sweep below the zone, then a CLOSED bullish 5M candle back above it")

        setup_payload = {
            "has_trade": has_trade,
            "is_active": has_trade,
            "status": "SETUP_CONFIRMED" if has_trade else ("NEWS_FREEZE" if not news_ok else ("DATA_STALE" if not data_ok else "NO_TRADE_WAITING")),
            "direction": direction,
            "setup_name": setup_name,
            "trade_mode": trade_mode,
            "mode_label": mode_label,
            "grade": grade if (cand or has_trade) else None,
            "grade_notes": grade_notes if cand else [],
            "score": score if cand else None,
            "score_max": 14,
            "score_reasons": score_reasons,
            "score_points": score_pts,
            "atr15": atr15,
            "rr": rr,
            "trade_style": "SCALP_THEN_RUNNER",
            "entry": entry,
            "stop_loss": sl,
            "risk_pips": risk_pips,
            "be_trigger": be_trigger,
            "be_pips": 50.0,
            "tp1": tp1,
            "tp1_pips": tp1_pips,
            "tp2": tp2,
            "tp2_pips": tp2_pips,
            "rr_ratio": rr_ratio,
            "recommended_lot": lot_size,
            "is_reload": is_reload,
            "waiting_reason": waiting_reason,
            "blockers": blockers,
            "watch_zone": f"{active_zone_str} • TP {tp2:.2f}",
            "required_confirmation": req_confirm,
            "rule_checks": rule_checks,
            "confluences": confluences,
            "session": session,
            "discipline": guard,
            "mtf_bias": {"h4": h4_info, "h1": h1_info, "m30": m30_info, "m15": m15_info, "m5": m5_info},
            "action_guide": (waiting_reason if not has_trade else
                             f"Enter {lot_size} lot {direction} at {entry:.2f} | SL {sl:.2f} | TP1 {tp1:.2f} (50-100p scalp: book 50%, SL to entry) | "
                             f"SL to Break-Even at +50p ({be_trigger:.2f}) | runner to TP2 {tp2:.2f}. No limit orders - market entry after the closed candle."
                             + (" RE-ENTRY: half lot." if is_reload else "")),
            "news_status": news.folder_state,
            "current_price": round(live_px, 2),
        }

        return {
            "status": setup_payload["status"],
            "has_trade": has_trade,
            "setup": setup_payload,
            "ranges": ranges,
            "candles_5m": candles_5m[-3:] if candles_5m else [],
            "timestamp_pkt": news.current_time_pkt,
            "discipline": guard,
        }


strategy_engine = MeirajStrategyEngine()
