from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from datetime import datetime, timezone, timedelta
import logging

from .live_market import live_market
from .clock import now_pkt as _clock_now_pkt

logger = logging.getLogger(__name__)
PKT_TZ = timezone(timedelta(hours=5))


class MarkedLevel(BaseModel):
    label: str
    price: float
    role: str  # "RESISTANCE", "SUPPORT", "EQ", "OB_ZONE", "LIQUIDITY_SWEEP"
    color: str  # "RED", "WHITE", "AMBER"


class KeyInstitutionalPoint(BaseModel):
    label: str
    kind: str  # "OB_SUPPLY", "OB_DEMAND", "FVG_SUPPLY", "FVG_DEMAND", "MAJOR_RESISTANCE", "MAJOR_SUPPORT", "SR_FLIP"
    timeframe: str
    priority_rank: int = 1  # 4=4H, 3=1H, 2=30M, 1=15M (larger TF = stronger OB/FVG)
    tf_grade: str = "LTF"
    price: float
    zone_high: float
    zone_low: float
    touches: int
    status: str  # "FRESH", "TESTED", "ACTIVE"
    distance_pips: float


class TimeframeMultiPoints(BaseModel):
    timeframe: str
    color: str  # "RED" or "WHITE"
    range_top: float
    range_bottom: float
    equilibrium_50: float
    wick_high_bsl: float
    wick_low_ssl: float
    span_pips: float
    points: List[MarkedLevel]


class RangeLevel(BaseModel):
    timeframe: str
    range_top: float
    range_bottom: float
    equilibrium_50: float
    wick_high_bsl: float
    wick_low_ssl: float
    color: str
    description: str


class MeirajRangeModel(BaseModel):
    date_label: str
    current_price: float
    shared_1h_with_ltf: bool
    htf_range: RangeLevel
    ltf_range: RangeLevel
    internal_5m_range: Optional[RangeLevel] = None
    h4_multi: TimeframeMultiPoints
    h1_multi: Optional[TimeframeMultiPoints] = None
    ltf_shared_multi: TimeframeMultiPoints
    m5_internal_multi: Optional[TimeframeMultiPoints] = None
    key_points: List[KeyInstitutionalPoint] = []
    rules_applied: List[str]


class RangeEngine:
    """
    Deep-Chart Meiraj SMC Daily Dynamic Range & Key-Point Engine:
    1. Daily fresh reset in PKT timezone with date stamped cleanly at top.
    2. Isolates the true post-impulse dealing/consolidation box for 30M/15M/5M (and 1H when aligned),
       preventing stale earlier spikes from distorting active intraday ranges.
    3. 4H provides the active 24-36h macro dealing structure (slightly wider than LTF).
    4. Deep-scans 4H & 1H candles for genuine unmitigated 4H Order Blocks (Supply/Demand) and
       multi-touch Major Support / Resistance levels, deduplicated and sorted High -> Low.
    """

    @staticmethod
    def _today_start_ms_pkt() -> int:
        now_pkt = _clock_now_pkt()
        midnight_pkt = now_pkt.replace(hour=0, minute=0, second=0, microsecond=0)
        return int(midnight_pkt.timestamp() * 1000)

    @staticmethod
    def _extract_post_impulse_window(
        candles: List[Dict[str, float]],
        min_bars: int = 5,
        max_bars: int = 12,
        min_impulse_usd: float = 11.0,
    ) -> List[Dict[str, float]]:
        """Walks backwards through closed candles to anchor the range right after the last major expansion leg."""
        if len(candles) <= min_bars + 1:
            return candles

        closed = candles[:-1]
        bodies = [abs(c["close"] - c["open"]) for c in closed[-max_bars:]]
        avg_body = sum(bodies) / max(len(bodies), 1)
        impulse_thresh = max(avg_body * 1.9, min_impulse_usd)

        # Look backwards after at least min_bars closed candles; stop right after an impulse bar
        cutoff_idx = max(0, len(closed) - max_bars)
        for idx in range(len(closed) - 1, cutoff_idx - 1, -1):
            bars_after = (len(closed) - 1) - idx
            if bars_after >= min_bars and abs(closed[idx]["close"] - closed[idx]["open"]) >= impulse_thresh:
                return candles[idx + 1:]

        return candles[-max_bars - 1:]

    @staticmethod
    def _build_dynamic_points(
        candles: List[Dict[str, float]],
        tf_label: str,
        color: str,
        fallback_px: float
    ) -> TimeframeMultiPoints:
        if not candles or len(candles) < 2:
            px = round(fallback_px, 2)
            return TimeframeMultiPoints(
                timeframe=tf_label,
                color=color,
                range_top=px,
                range_bottom=px,
                equilibrium_50=px,
                wick_high_bsl=px,
                wick_low_ssl=px,
                span_pips=0.0,
                points=[],
            )

        closed = candles[:-1] if len(candles) > 2 else candles
        body_highs = [max(c["open"], c["close"]) for c in closed]
        body_lows = [min(c["open"], c["close"]) for c in closed]
        wick_highs = [c["high"] for c in candles]
        wick_lows = [c["low"] for c in candles]

        top = round(max(body_highs), 2)
        bottom = round(min(body_lows), 2)
        span = max(top - bottom, 0.5)
        eq = round((top + bottom) / 2, 2)
        w_high = round(max(wick_highs), 2)
        w_low = round(min(wick_lows), 2)
        last_px = candles[-1]["close"]

        pts: List[MarkedLevel] = []

        if w_high >= top + 0.80:
            pts.append(MarkedLevel(label="BSL Sweep Wick High", price=w_high, role="LIQUIDITY_SWEEP", color=color))

        pts.append(MarkedLevel(label="Range Top (Body Close)", price=top, role="RESISTANCE", color=color))

        if len(closed) >= 4:
            recent_half = closed[-(max(2, len(closed) // 2)):]
            cand_levels = [
                round(max(max(c["open"], c["close"]) for c in recent_half), 2),
                round(min(min(c["open"], c["close"]) for c in recent_half), 2),
            ]
            distinct = [
                p for p in cand_levels
                if abs(p - top) >= 2.50 and abs(p - bottom) >= 2.50 and abs(p - eq) >= 2.00
            ]
            if distinct:
                pivot = min(distinct, key=lambda x: abs(x - last_px))
                pts.append(MarkedLevel(label="Internal S/R Pivot", price=pivot, role="OB_ZONE", color=color))

        if span >= 8.0:
            pts.append(MarkedLevel(label="50% Mid-Range (EQ)", price=eq, role="EQ", color="AMBER"))

        pts.append(MarkedLevel(label="Range Bottom (Body Close)", price=bottom, role="SUPPORT", color=color))

        if w_low <= bottom - 0.80:
            pts.append(MarkedLevel(label="SSL Sweep Wick Low", price=w_low, role="LIQUIDITY_SWEEP", color=color))

        pts.sort(key=lambda p: p.price, reverse=True)

        return TimeframeMultiPoints(
            timeframe=tf_label,
            color=color,
            range_top=top,
            range_bottom=bottom,
            equilibrium_50=eq,
            wick_high_bsl=w_high,
            wick_low_ssl=w_low,
            span_pips=round(span * 10, 1),
            points=pts,
        )

    @staticmethod
    def _extract_key_institutional_points(
        c_4h: List[Dict[str, float]],
        c_1h: List[Dict[str, float]],
        c_30m: List[Dict[str, float]],
        c_15m: List[Dict[str, float]],
        current_price: float,
    ) -> List[KeyInstitutionalPoint]:
        """Deep-analyzes HTF->LTF Order Blocks, Fair Value Gaps (FVGs), and Major S/R pivots.
        Strictly ranks higher timeframes stronger (4H > 1H > 30M > 15M) for both FVG & OB.
        """
        key_pts: List[KeyInstitutionalPoint] = []
        tf_configs = [
            ("4H", c_4h[:-1] if len(c_4h) > 3 else c_4h, 4, "PRIME", 8.0, 2.0),
            ("1H", c_1h[:-1] if len(c_1h) > 4 else c_1h, 3, "STRONG", 5.0, 1.2),
            ("30M", c_30m[:-1] if len(c_30m) > 5 else c_30m, 2, "VALID", 3.5, 0.9),
            ("15M", c_15m[:-1] if len(c_15m) > 6 else c_15m, 1, "MICRO", 2.5, 0.7),
        ]

        ob_fvg_candidates: List[KeyInstitutionalPoint] = []

        # 1. Scan Order Blocks & 3-Candle Fair Value Gaps (FVGs) ordered 4H -> 1H -> 30M -> 15M
        for tf_name, candles, rank, grade, min_ob_disp, min_fvg_gap in tf_configs:
            if len(candles) < 4:
                continue

            # Fair Value Gaps (FVG: 3-candle imbalance c[i-1], c[i], c[i+1])
            for i in range(len(candles) - 2, 0, -1):
                c_prev = candles[i - 1]
                c_next = candles[i + 1]
                after = candles[i + 2:]

                # Bearish FVG (Supply Gap)
                if c_next["high"] < c_prev["low"] and (c_prev["low"] - c_next["high"]) >= min_fvg_gap:
                    hi = round(c_prev["low"], 2)
                    lo = round(c_next["high"], 2)
                    broken = any(c["close"] > hi for c in after)
                    if not broken and hi >= current_price - 2.5:
                        taps = sum(1 for c in after if c["high"] >= lo and c["low"] <= hi)
                        mid = round((hi + lo) / 2, 2)
                        ob_fvg_candidates.append(KeyInstitutionalPoint(
                            label=f"{tf_name} Bearish FVG ({grade})",
                            kind="FVG_SUPPLY",
                            timeframe=tf_name,
                            priority_rank=rank,
                            tf_grade=f"{tf_name} {grade}",
                            price=mid,
                            zone_high=hi,
                            zone_low=lo,
                            touches=taps,
                            status="FRESH" if taps == 0 else "TESTED",
                            distance_pips=round((mid - current_price) * 10, 1),
                        ))

                # Bullish FVG (Demand Gap)
                elif c_next["low"] > c_prev["high"] and (c_next["low"] - c_prev["high"]) >= min_fvg_gap:
                    hi = round(c_next["low"], 2)
                    lo = round(c_prev["high"], 2)
                    broken = any(c["close"] < lo for c in after)
                    if not broken and lo <= current_price + 2.5:
                        taps = sum(1 for c in after if c["low"] <= hi and c["high"] >= lo)
                        mid = round((hi + lo) / 2, 2)
                        ob_fvg_candidates.append(KeyInstitutionalPoint(
                            label=f"{tf_name} Bullish FVG ({grade})",
                            kind="FVG_DEMAND",
                            timeframe=tf_name,
                            priority_rank=rank,
                            tf_grade=f"{tf_name} {grade}",
                            price=mid,
                            zone_high=hi,
                            zone_low=lo,
                            touches=taps,
                            status="FRESH" if taps == 0 else "TESTED",
                            distance_pips=round((mid - current_price) * 10, 1),
                        ))

            # Order Blocks (4H, 1H, 30M strong institutional bases)
            if rank >= 2:
                for i in range(len(candles) - 2, 0, -1):
                    cur = candles[i]
                    nxt = candles[i + 1]
                    cur_body = abs(cur["close"] - cur["open"])
                    nxt_body = abs(nxt["close"] - nxt["open"])
                    after = candles[i + 2:]

                    if cur["close"] > cur["open"] and nxt["close"] < nxt["open"] and nxt_body >= max(cur_body * 1.1, min_ob_disp):
                        hi = round(cur["high"], 2)
                        lo = round(min(cur["open"], cur["close"]), 2)
                        if not any(c["close"] > hi for c in after):
                            taps = sum(1 for c in after if c["high"] >= lo and c["low"] <= hi)
                            mid = round((hi + lo) / 2, 2)
                            ob_fvg_candidates.append(KeyInstitutionalPoint(
                                label=f"{tf_name} Bearish OB ({grade})",
                                kind="OB_SUPPLY",
                                timeframe=tf_name,
                                priority_rank=rank,
                                tf_grade=f"{tf_name} {grade}",
                                price=mid,
                                zone_high=hi,
                                zone_low=lo,
                                touches=taps,
                                status="FRESH" if taps == 0 else "TESTED",
                                distance_pips=round((mid - current_price) * 10, 1),
                            ))

                    elif cur["close"] < cur["open"] and nxt["close"] > nxt["open"] and nxt_body >= max(cur_body * 1.1, min_ob_disp):
                        hi = round(max(cur["open"], cur["close"]), 2)
                        lo = round(cur["low"], 2)
                        if not any(c["close"] < lo for c in after):
                            taps = sum(1 for c in after if c["low"] <= hi and c["high"] >= lo)
                            mid = round((hi + lo) / 2, 2)
                            ob_fvg_candidates.append(KeyInstitutionalPoint(
                                label=f"{tf_name} Bullish OB ({grade})",
                                kind="OB_DEMAND",
                                timeframe=tf_name,
                                priority_rank=rank,
                                tf_grade=f"{tf_name} {grade}",
                                price=mid,
                                zone_high=hi,
                                zone_low=lo,
                                touches=taps,
                                status="FRESH" if taps == 0 else "TESTED",
                                distance_pips=round((mid - current_price) * 10, 1),
                            ))

                    # Hidden Base (HB) + full wick zone on 4H / 1H before displacement
                    if rank >= 3 and (cur["high"] - cur["low"]) > 0.2 and cur_body <= 0.45 * (cur["high"] - cur["low"]):
                        if nxt["close"] < nxt["open"] and nxt_body >= max(cur_body * 1.8, min_ob_disp * 1.15):
                            hi = round(cur["high"], 2)
                            lo = round(cur["low"], 2)
                            if not any(c["close"] > hi for c in after):
                                taps = sum(1 for c in after if c["high"] >= lo and c["low"] <= hi)
                                mid = round((hi + lo) / 2, 2)
                                ob_fvg_candidates.append(KeyInstitutionalPoint(
                                    label=f"{tf_name} Bearish HB + Wick ({grade})",
                                    kind="HB_SUPPLY",
                                    timeframe=tf_name,
                                    priority_rank=rank,
                                    tf_grade=f"{tf_name} {grade}",
                                    price=mid,
                                    zone_high=hi,
                                    zone_low=lo,
                                    touches=taps,
                                    status="FRESH" if taps == 0 else "TESTED",
                                    distance_pips=round((mid - current_price) * 10, 1),
                                ))
                        elif nxt["close"] > nxt["open"] and nxt_body >= max(cur_body * 1.8, min_ob_disp * 1.15):
                            hi = round(cur["high"], 2)
                            lo = round(cur["low"], 2)
                            if not any(c["close"] < lo for c in after):
                                taps = sum(1 for c in after if c["low"] <= hi and c["high"] >= lo)
                                mid = round((hi + lo) / 2, 2)
                                ob_fvg_candidates.append(KeyInstitutionalPoint(
                                    label=f"{tf_name} Bullish HB + Wick ({grade})",
                                    kind="HB_DEMAND",
                                    timeframe=tf_name,
                                    priority_rank=rank,
                                    tf_grade=f"{tf_name} {grade}",
                                    price=mid,
                                    zone_high=hi,
                                    zone_low=lo,
                                    touches=taps,
                                    status="FRESH" if taps == 0 else "TESTED",
                                    distance_pips=round((mid - current_price) * 10, 1),
                                ))

        # Keep strongest HTF OBs & FVGs first (4H > 1H > 30M > 15M), preferring fresh and nearest, max 5 zones
        ob_fvg_candidates.sort(key=lambda z: (z.priority_rank, 1 if z.status == "FRESH" else 0, -abs(z.distance_pips)), reverse=True)
        for cand in ob_fvg_candidates:
            if len(key_pts) >= 5:
                break
            # Allow one OB and one FVG per price band unless almost identical price & same kind
            if any(abs(cand.price - ex.price) < 1.8 and cand.kind == ex.kind for ex in key_pts):
                continue
            key_pts.append(cand)

        # 2. Extract Major 4H & 1H Swing Support / Resistance pivots (with touch count)
        closed_4h = c_4h[:-1] if len(c_4h) > 3 else c_4h
        closed_1h = c_1h[:-1] if len(c_1h) > 5 else c_1h
        swing_candidates: List[Dict[str, Any]] = []
        for tf_name, candles, rank in [("4H", closed_4h, 4), ("1H", closed_1h, 3)]:
            if len(candles) < 5:
                continue
            for i in range(2, len(candles) - 2):
                b_hi = max(candles[i]["open"], candles[i]["close"])
                b_lo = min(candles[i]["open"], candles[i]["close"])
                win_hi = max(candles[j]["high"] for j in range(i - 2, i + 3))
                win_lo = min(candles[j]["low"] for j in range(i - 2, i + 3))

                if candles[i]["high"] >= win_hi:
                    touches = sum(1 for c in candles if abs(max(c["open"], c["close"]) - b_hi) <= 1.8 or abs(c["high"] - candles[i]["high"]) <= 1.8)
                    swing_candidates.append({"tf": tf_name, "rank": rank, "price": round(b_hi, 2), "touches": touches, "type": "RES"})
                if candles[i]["low"] <= win_lo:
                    touches = sum(1 for c in candles if abs(min(c["open"], c["close"]) - b_lo) <= 1.8 or abs(c["low"] - candles[i]["low"]) <= 1.8)
                    swing_candidates.append({"tf": tf_name, "rank": rank, "price": round(b_lo, 2), "touches": touches, "type": "SUP"})

        kept_prices = [kp.price for kp in key_pts]
        swing_candidates.sort(key=lambda s: (s["rank"], s["touches"]), reverse=True)

        sr_added = 0
        for sc in swing_candidates:
            if sr_added >= 3:
                break
            px = sc["price"]
            if any(abs(px - existing) < 2.50 for existing in kept_prices):
                continue
            kept_prices.append(px)
            is_above = px >= current_price
            role_label = "Major Resistance" if is_above else "Major Support"
            if (sc["type"] == "SUP" and is_above) or (sc["type"] == "RES" and not is_above):
                kind = "SR_FLIP"
                role_label = f"{sc['tf']} S/R Flip Pivot"
            else:
                kind = "MAJOR_RESISTANCE" if is_above else "MAJOR_SUPPORT"
                role_label = f"{sc['tf']} {role_label}"

            key_pts.append(KeyInstitutionalPoint(
                label=role_label,
                kind=kind,
                timeframe=sc["tf"],
                priority_rank=sc["rank"],
                tf_grade=f"{sc['tf']} {'PRIME' if sc['rank'] == 4 else 'STRONG'}",
                price=px,
                zone_high=round(px + 0.75, 2),
                zone_low=round(px - 0.75, 2),
                touches=sc["touches"],
                status="ACTIVE" if sc["touches"] >= 2 else "TESTED",
                distance_pips=round((px - current_price) * 10, 1),
            ))
            sr_added += 1

        key_pts.sort(key=lambda p: p.price, reverse=True)
        return key_pts

    @classmethod
    def _detect_conditional_5m_internal(
        cls,
        candles_5m: List[Dict[str, float]],
        main_top: float,
        main_bottom: float,
        fallback_px: float
    ) -> Optional[TimeframeMultiPoints]:
        """Returns 5M Internal Sub-Range ONLY when a genuine tight two-way box exists inside the main range."""
        if not candles_5m or len(candles_5m) < 9:
            return None

        window = candles_5m[-9:-1]
        b_hi = max(max(c["open"], c["close"]) for c in window)
        b_lo = min(min(c["open"], c["close"]) for c in window)
        m5_span = b_hi - b_lo
        main_span = max(main_top - main_bottom, 1.0)

        bulls = sum(1 for c in window if c["close"] >= c["open"])
        bears = sum(1 for c in window if c["close"] < c["open"])

        is_meaningful_size = 4.0 <= m5_span <= (main_span * 0.65)
        is_inside_main = (b_hi <= main_top + 1.0) and (b_lo >= main_bottom - 1.0)
        is_consolidating = (bulls >= 2 and bears >= 2)

        if is_meaningful_size and is_inside_main and is_consolidating:
            return cls._build_dynamic_points(candles_5m[-9:], "5M Internal Box", "WHITE", fallback_px)
        return None

    @classmethod
    def calculate_mtf_ranges(cls, current_price: Optional[float] = None) -> MeirajRangeModel:
        if current_price is None:
            current_price = live_market.get_live_price()

        today_ms = cls._today_start_ms_pkt()
        date_label = _clock_now_pkt().strftime("%a, %d %b %Y • PKT")

        c_4h = live_market.get_intraday_candles("4h", limit=24)
        c_1h_all = live_market.get_intraday_candles("1h", limit=28)
        c_30m_all = live_market.get_intraday_candles("30m", limit=36)
        c_15m_all = live_market.get_intraday_candles("15m", limit=60)
        c_5m_all = live_market.get_intraday_candles("5m", limit=24)

        # 4H Active Macro Dealing Structure (last 6-8 closed bars = ~24-32h current swing, slightly wider than LTF)
        c_4h_active = cls._extract_post_impulse_window(c_4h, min_bars=5, max_bars=8, min_impulse_usd=28.0)

        # 1H Today's Active Session Leg (anchored post any extreme midnight/dawn spike so active box aligns cleanly)
        c_1h_today = [c for c in c_1h_all if c["time_ms"] >= today_ms]
        if len(c_1h_today) < 3:
            c_1h_today = c_1h_all[-8:] if len(c_1h_all) >= 8 else c_1h_all
        c_1h_active = cls._extract_post_impulse_window(c_1h_today, min_bars=2, max_bars=8, min_impulse_usd=15.0)

        # 30M / 15M Shared Active Intraday Dealing Box (post latest impulse expansion)
        c_30m_active = cls._extract_post_impulse_window(c_30m_all, min_bars=4, max_bars=10, min_impulse_usd=14.0)
        c_15m_active = cls._extract_post_impulse_window(c_15m_all, min_bars=6, max_bars=14, min_impulse_usd=11.0)

        h4_multi = cls._build_dynamic_points(c_4h_active, "4H HTF", "RED", current_price)
        h1_pts = cls._build_dynamic_points(c_1h_active, "1H Today", "RED", current_price)
        ltf_30m = cls._build_dynamic_points(c_30m_active, "30M", "WHITE", current_price)
        ltf_15m = cls._build_dynamic_points(c_15m_active, "15M", "WHITE", current_price)

        # Combine 30M & 15M cleanly when overlapping (prefer tighter 15M/30M consensus)
        ltf_pts = ltf_15m if abs(ltf_30m.range_top - ltf_15m.range_top) <= 3.0 else ltf_30m

        shares_1h = (
            abs(h1_pts.range_top - ltf_pts.range_top) <= 3.0
            and abs(h1_pts.range_bottom - ltf_pts.range_bottom) <= 3.0
        )

        if shares_1h:
            ltf_pts.timeframe = "1H / 30M / 15M / 5M (Shared Active Box)"
            h1_separate = None
        else:
            ltf_pts.timeframe = "30M / 15M / 5M (Active Intraday Box)"
            h1_separate = h1_pts

        m5_internal = cls._detect_conditional_5m_internal(c_5m_all, ltf_pts.range_top, ltf_pts.range_bottom, current_price)
        key_points = cls._extract_key_institutional_points(c_4h, c_1h_all, c_30m_all, c_15m_all, current_price)

        htf_compat = RangeLevel(
            timeframe="4H HTF",
            range_top=h4_multi.range_top,
            range_bottom=h4_multi.range_bottom,
            equilibrium_50=h4_multi.equilibrium_50,
            wick_high_bsl=h4_multi.wick_high_bsl,
            wick_low_ssl=h4_multi.wick_low_ssl,
            color="RED",
            description="🔴 4H Macro Dealing Range (Red Lines)"
        )

        ltf_compat = RangeLevel(
            timeframe=ltf_pts.timeframe,
            range_top=ltf_pts.range_top,
            range_bottom=ltf_pts.range_bottom,
            equilibrium_50=ltf_pts.equilibrium_50,
            wick_high_bsl=ltf_pts.wick_high_bsl,
            wick_low_ssl=ltf_pts.wick_low_ssl,
            color="WHITE",
            description="⚪ Today's Shared Session Dealing Range"
        )

        m5_compat = None
        if m5_internal:
            m5_compat = RangeLevel(
                timeframe="5M Internal Sub-Range",
                range_top=m5_internal.range_top,
                range_bottom=m5_internal.range_bottom,
                equilibrium_50=m5_internal.equilibrium_50,
                wick_high_bsl=m5_internal.wick_high_bsl,
                wick_low_ssl=m5_internal.wick_low_ssl,
                color="WHITE",
                description="⚪ Active 5M Internal Consolidation Box"
            )

        return MeirajRangeModel(
            date_label=date_label,
            current_price=round(current_price, 2),
            shared_1h_with_ltf=shares_1h,
            htf_range=htf_compat,
            ltf_range=ltf_compat,
            internal_5m_range=m5_compat,
            h4_multi=h4_multi,
            h1_multi=h1_separate,
            ltf_shared_multi=ltf_pts,
            m5_internal_multi=m5_internal,
            key_points=key_points,
            rules_applied=[
                f"Daily Fresh Ranges for {date_label} anchored post-impulse.",
                "5M, 15M, 30M share the active box (with 1H when aligned); 4H sits slightly wider.",
                "Higher Timeframe Rule: Larger TF gives stronger OBs & FVGs (4H > 1H > 30M > 15M)."
            ]
        )


range_engine = RangeEngine()
