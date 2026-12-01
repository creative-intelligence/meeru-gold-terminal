from typing import Dict, Any, List, Optional
import asyncio
import logging

from .live_market import live_market
from .news_engine import news_engine
from .htf_engine import htf_engine
from .range_engine import range_engine
from .confirmation_engine import confirmation_engine, CandleData

logger = logging.getLogger(__name__)


class MeirajStrategyEngine:
    """
    Unified Dynamic Meiraj SMC Multi-Timeframe Strategy Engine.
    1. Live Dynamic MSS Bias across ALL 5 Timeframes (4H, 1H, 30M, 15M, 5M).
    2. Strict Multi-Timeframe Alignment: Requires 4H + 1H agreement (no conflicting blind entries!).
    3. Strict News Firewall: Both RED and ORANGE USD news times block trades (NEWS TIME • NO TRADING).
    4. Strict Edge + Sweep + Closed 5M Confirmation.
    """

    @classmethod
    async def evaluate_live_setup(cls, price_override: Optional[float] = None) -> Dict[str, Any]:
        news = await news_engine.fetch_calendar()
        return await asyncio.to_thread(cls._evaluate_sync, price_override, news)

    @classmethod
    def _evaluate_sync(cls, price_override: Optional[float], news: Any) -> Dict[str, Any]:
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

        range_top = ltf.range_top
        range_bottom = ltf.range_bottom
        range_eq = ltf.equilibrium_50
        wick_high = ltf.wick_high_bsl
        wick_low = ltf.wick_low_ssl

        eff_bottom = m5_int.range_bottom if (m5_int and (m5_int.range_top - m5_int.range_bottom) >= 5.0 and live_px >= m5_int.range_bottom - 3.0) else range_bottom
        eff_top = m5_int.range_top if (m5_int and (m5_int.range_top - m5_int.range_bottom) >= 5.0 and live_px >= m5_int.range_bottom - 3.0) else range_top
        eff_span = max(eff_top - eff_bottom, 3.0)

        c5_closed_1 = candles_5m[-2] if candles_5m and len(candles_5m) >= 2 else {"open": live_px, "high": live_px, "low": live_px, "close": live_px, "volume": 0.0, "time_ms": 0}
        c5_forming = candles_5m[-1] if candles_5m else c5_closed_1

        c_eval_1 = confirmation_engine.evaluate_candle(
            CandleData(open=c5_closed_1["open"], high=c5_closed_1["high"], low=c5_closed_1["low"], close=c5_closed_1["close"], volume=c5_closed_1.get("volume", 0.0))
        )

        recent_5m_slice = (candles_5m[-4:-1] if candles_5m and len(candles_5m) >= 4 else [c5_closed_1])
        recent_5m_low = min(c["low"] for c in recent_5m_slice)
        recent_5m_high = max(c["high"] for c in recent_5m_slice)

        ssl_swept = recent_5m_low <= (eff_bottom + 0.50) or recent_5m_low <= (range_bottom + 0.50)
        bsl_swept = recent_5m_high >= (eff_top - 0.50) or recent_5m_high >= (range_top - 0.50)

        # Strict HTF Alignment Lock: 4H & 1H must align in direction
        direction = "SELL" if h4_bias == "BEARISH" else "BUY"
        htf_aligned = (h4_bias == h1_info["bias"])
        news_ok = not news.is_lockout_active
        lot_size = 0.01

        premium_zone_min = round(eff_bottom + (eff_span * 0.65), 2)
        discount_zone_max = round(eff_bottom + (eff_span * 0.35), 2)

        has_trade = False
        setup_name = f"Scanning {direction} Setup (4H {h4_bias} / 1H {h1_info['bias']})"
        trade_mode = "WAITING_CONFLUENCE"
        waiting_reason = ""
        confluences: List[str] = []

        entry = round(live_px, 2)
        sl = round(live_px, 2)
        be_trigger = round(live_px, 2)
        tp1 = round(range_eq, 2)
        tp2 = round(range_bottom, 2)
        mode_label = ""

        nearby_sell_poi = next(
            (kp for kp in ranges.key_points if kp.kind in ["4H_OB_SUPPLY", "MAJOR_RESISTANCE", "SR_FLIP"] and (kp.zone_low - 1.0) <= max(live_px, recent_5m_high) <= (kp.zone_high + 1.0)),
            None
        )
        nearby_buy_poi = next(
            (kp for kp in ranges.key_points if kp.kind in ["4H_OB_DEMAND", "MAJOR_SUPPORT", "SR_FLIP"] and (kp.zone_low - 1.0) <= min(live_px, recent_5m_low) <= (kp.zone_high + 1.0)),
            None
        )

        if direction == "SELL":
            in_sell_edge = (live_px >= premium_zone_min) or (recent_5m_high >= eff_top - 1.0) or (nearby_sell_poi is not None)
            bear_5m_confirm = (c5_closed_1["close"] < c5_closed_1["open"]) and (
                c5_closed_1["close"] <= eff_top or c_eval_1.is_valid_reversal_trigger or c_eval_1.is_valid_continuation_trigger
            )

            if news_ok and htf_aligned and in_sell_edge and bsl_swept and bear_5m_confirm and (entry - eff_bottom >= 4.0):
                has_trade = True
                trade_mode = "RANGE_TOP_SHORT"
                poi_tag = nearby_sell_poi.label if nearby_sell_poi else "Range Top Supply"
                setup_name = f"Meiraj Autonomous {poi_tag} Short (Target {eff_bottom:.2f})"
                sl = round(min(max(recent_5m_high, c5_closed_1["high"]) + 1.80, entry + 6.00), 2)
                be_trigger = round(entry - 3.00, 2)
                tp1 = round(min(range_eq, entry - 4.50), 2)
                tp2 = round(eff_bottom, 2)
                mode_label = f"4H+1H Bearish Aligned • Sell Range Top ➔ 50% TP1 ({tp1:.2f}) ➔ TP2 ({tp2:.2f})"
                confluences = [
                    f"MTF Structure Aligned: 4H ({h4_info['tag']}) + 1H ({h1_info['tag']})",
                    f"BSL Swept at {recent_5m_high:.2f} near Range Top ({eff_top:.2f})",
                    f"Closed 5M Bearish Confirmation ({c5_closed_1['open']:.2f} ➔ {c5_closed_1['close']:.2f})",
                    "USD News Clear (No Red/Orange Lockout)"
                ]
            else:
                sl = round(min(max(wick_high, eff_top) + 2.00, eff_top + 6.00), 2)
                be_trigger = round(entry - 3.00, 2)
                tp1 = round(range_eq, 2)
                tp2 = round(eff_bottom, 2)
                mode_label = "NEWS TIME • NO TRADING" if not news_ok else f"Wait for SELL Edge ({eff_top:.2f}) • Counter-Trend BUY Blocked"
                if not news_ok:
                    waiting_reason = news.lockout_reason
                elif not htf_aligned:
                    waiting_reason = f"HTF Mismatch: 4H is {h4_bias} while 1H is {h1_info['bias']}. Waiting for both to align BEARISH before selling."
                elif not in_sell_edge:
                    waiting_reason = (
                        f"4H & 1H bias is BEARISH (Buys blocked). Price ({live_px:.2f}) is in mid/low zone — "
                        f"wait for price to reach Range Top ({eff_top:.2f}) / Premium ({premium_zone_min:.2f}+) and reject bearish on 5M."
                    )
                elif bsl_swept and c5_forming["close"] < c5_forming["open"]:
                    waiting_reason = (
                        f"Range Top ({eff_top:.2f}) swept and current 5M candle is forming bearish "
                        f"({c5_forming['open']:.2f} ➔ {c5_forming['close']:.2f}). Waiting for 5M candle close confirmation."
                    )
                else:
                    waiting_reason = (
                        f"Price ({live_px:.2f}) is near upper zone, but closed 5M candle ({c5_closed_1['open']:.2f} ➔ {c5_closed_1['close']:.2f}) "
                        f"has not confirmed a bearish sweep rejection yet."
                    )
        else:
            in_buy_edge = (live_px <= discount_zone_max) or (recent_5m_low <= eff_bottom + 1.0) or (nearby_buy_poi is not None)
            bull_5m_confirm = (c5_closed_1["close"] > c5_closed_1["open"]) and (
                c5_closed_1["close"] >= eff_bottom or c_eval_1.is_valid_reversal_trigger or c_eval_1.is_valid_continuation_trigger
            )

            if news_ok and htf_aligned and in_buy_edge and ssl_swept and bull_5m_confirm and (eff_top - entry >= 4.0):
                has_trade = True
                trade_mode = "RANGE_BOTTOM_LONG"
                poi_tag = nearby_buy_poi.label if nearby_buy_poi else "Range Bottom Demand"
                setup_name = f"Meiraj Autonomous {poi_tag} Long (Target {eff_top:.2f})"
                sl = round(max(min(recent_5m_low, c5_closed_1["low"]) - 1.80, entry - 6.00), 2)
                be_trigger = round(entry + 3.00, 2)
                tp1 = round(max(range_eq, entry + 4.50), 2)
                tp2 = round(eff_top, 2)
                mode_label = f"4H+1H Bullish Aligned • Buy Range Bottom ➔ 50% TP1 ({tp1:.2f}) ➔ TP2 ({tp2:.2f})"
                confluences = [
                    f"MTF Structure Aligned: 4H ({h4_info['tag']}) + 1H ({h1_info['tag']})",
                    f"SSL Swept at {recent_5m_low:.2f} near Range Bottom ({eff_bottom:.2f})",
                    f"Closed 5M Bullish Confirmation ({c5_closed_1['open']:.2f} ➔ {c5_closed_1['close']:.2f})",
                    "USD News Clear (No Red/Orange Lockout)"
                ]
            else:
                sl = round(max(min(wick_low, eff_bottom) - 2.00, eff_bottom - 6.00), 2)
                be_trigger = round(entry + 3.00, 2)
                tp1 = round(range_eq, 2)
                tp2 = round(eff_top, 2)
                mode_label = "NEWS TIME • NO TRADING" if not news_ok else f"Wait for BUY Edge ({eff_bottom:.2f}) • Counter-Trend SELL Blocked"
                if not news_ok:
                    waiting_reason = news.lockout_reason
                elif not htf_aligned:
                    waiting_reason = f"HTF Mismatch: 4H is {h4_bias} while 1H is {h1_info['bias']}. Waiting for both to align BULLISH before buying."
                elif not in_buy_edge:
                    waiting_reason = (
                        f"4H & 1H bias is BULLISH (Sells blocked). Wait for price ({live_px:.2f}) to pull back into Discount ({discount_zone_max:.2f}) with a 5M bullish close."
                    )
                else:
                    waiting_reason = (
                        f"Price ({live_px:.2f}) is in Discount Zone. Waiting for SSL sweep + closed 5M bullish confirmation."
                    )

        risk_pips = round(abs(entry - sl) * 10, 1)
        tp1_pips = round(abs(entry - tp1) * 10, 1)
        tp2_pips = round(abs(entry - tp2) * 10, 1)
        rr_ratio = f"1 : {round(tp2_pips / max(risk_pips, 1), 2)}"

        poi_hit = nearby_sell_poi if direction == "SELL" else nearby_buy_poi
        edge_pass = (live_px >= premium_zone_min or nearby_sell_poi is not None) if direction == "SELL" else (live_px <= discount_zone_max or nearby_buy_poi is not None)
        sweep_pass = bsl_swept if direction == "SELL" else ssl_swept

        rule_checks = [
            {"rule": "1. USD News Firewall (Red/Orange)", "passed": news_ok, "detail": news.folder_state},
            {"rule": f"2. MTF Bias Aligned ({direction} Only)", "passed": htf_aligned, "detail": f"4H: {h4_info['tag']} | 1H: {h1_info['tag']}"},
            {"rule": f"3. POI / Edge + Sweep [{eff_bottom:.2f}–{eff_top:.2f}]", "passed": (edge_pass and sweep_pass), "detail": f"Edge/POI: {poi_hit.label if poi_hit else ('YES' if edge_pass else 'MID/NO')} | Sweep: {'YES' if sweep_pass else 'NO'}"},
            {"rule": "4. Closed 5M Confirmation", "passed": has_trade, "detail": f"Closed: {c5_closed_1['open']:.2f}➔{c5_closed_1['close']:.2f} | Live: {c5_forming['close']:.2f}"},
        ]

        watch_zone = (
            f"{eff_top:.2f} — {max(wick_high, eff_top):.2f} (SELL Supply Edge • TP {eff_bottom:.2f})"
            if direction == "SELL"
            else f"{min(wick_low, eff_bottom):.2f} — {eff_bottom:.2f} (BUY Demand Edge • TP {eff_top:.2f})"
        )
        req_confirm = (
            "Wait for a sweep above Range Top followed by a closed BEARISH 5M candle"
            if direction == "SELL"
            else "Wait for a sweep below Range Bottom followed by a closed BULLISH 5M candle"
        )

        setup_payload = {
            "has_trade": has_trade,
            "is_active": has_trade,
            "status": "SETUP_CONFIRMED" if has_trade else ("NEWS_FREEZE" if not news_ok else "NO_TRADE_WAITING"),
            "direction": direction,
            "setup_name": setup_name,
            "trade_mode": trade_mode,
            "mode_label": mode_label,
            "entry": entry,
            "stop_loss": sl,
            "risk_pips": risk_pips,
            "be_trigger": be_trigger,
            "be_pips": 30.0,
            "tp1": tp1,
            "tp1_pips": tp1_pips,
            "tp2": tp2,
            "tp2_pips": tp2_pips,
            "rr_ratio": rr_ratio,
            "recommended_lot": lot_size,
            "is_reload": False,
            "waiting_reason": waiting_reason,
            "watch_zone": watch_zone,
            "required_confirmation": req_confirm,
            "rule_checks": rule_checks,
            "confluences": confluences,
            "mtf_bias": {
                "h4": h4_info,
                "h1": h1_info,
                "m30": m30_info,
                "m15": m15_info,
                "m5": m5_info,
            },
            "action_guide": waiting_reason if not has_trade else f"Enter {lot_size} lot {direction} at {entry:.2f} | SL: {sl:.2f} | Move SL to Break-Even at +30p ({be_trigger:.2f}).",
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
        }


strategy_engine = MeirajStrategyEngine()
