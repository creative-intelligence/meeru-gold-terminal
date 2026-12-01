from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from datetime import datetime, timezone, timedelta
import logging

from .live_market import live_market

logger = logging.getLogger(__name__)
PKT_TZ = timezone(timedelta(hours=5))


class MarkedLevel(BaseModel):
    label: str
    price: float
    role: str  # "RESISTANCE", "SUPPORT", "EQ", "OB_ZONE", "LIQUIDITY_SWEEP"
    color: str  # "RED", "WHITE", "AMBER"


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
    rules_applied: List[str]


class RangeEngine:
    """
    Meiraj SMC Daily Dynamic Range Engine:
    1. Resets fresh daily (PKT calendar day) with date stamped at top.
    2. Top/Bottom = levels where NO candle CLOSED (wicks ignored for box).
    3. Dynamic points: Only creates levels that are genuinely distinct (never forces 6 points).
    4. 5M, 15M, 30M share one box mostly (and 1H too when aligned); 4H sits slightly wider.
    5. 5M Internal Micro Range appears ONLY when an actual tighter consolidation forms inside the main box.
    """

    @staticmethod
    def _today_start_ms_pkt() -> int:
        now_pkt = datetime.now(PKT_TZ)
        midnight_pkt = now_pkt.replace(hour=0, minute=0, second=0, microsecond=0)
        return int(midnight_pkt.timestamp() * 1000)

    @staticmethod
    def _build_dynamic_points(
        candles: List[Dict[str, float]],
        tf_label: str,
        color: str,
        fallback_px: float
    ) -> TimeframeMultiPoints:
        if not candles or len(candles) < 2:
            top = round(fallback_px + 8.0, 2)
            bottom = round(fallback_px - 8.0, 2)
            eq = round(fallback_px, 2)
            return TimeframeMultiPoints(
                timeframe=tf_label,
                color=color,
                range_top=top,
                range_bottom=bottom,
                equilibrium_50=eq,
                wick_high_bsl=top,
                wick_low_ssl=bottom,
                span_pips=160.0,
                points=[
                    MarkedLevel(label=f"{tf_label} Top (Close)", price=top, role="RESISTANCE", color=color),
                    MarkedLevel(label=f"{tf_label} Bottom (Close)", price=bottom, role="SUPPORT", color=color),
                ]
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

        # Only include Wick High BSL if genuinely extends >= $0.80 above body top
        if w_high >= top + 0.80:
            pts.append(MarkedLevel(label="BSL Sweep Wick High", price=w_high, role="LIQUIDITY_SWEEP", color=color))

        pts.append(MarkedLevel(label="Range Top (Body Close)", price=top, role="RESISTANCE", color=color))

        # Only include internal S/R pivot if >= 4 candles and clearly distinct from top, bottom, and EQ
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

        # Include 50% Mid-Range EQ if range is meaningful (>= $8 / 80 pips)
        if span >= 8.0:
            pts.append(MarkedLevel(label="50% Mid-Range (EQ)", price=eq, role="EQ", color="AMBER"))

        pts.append(MarkedLevel(label="Range Bottom (Body Close)", price=bottom, role="SUPPORT", color=color))

        # Only include Wick Low SSL if genuinely extends >= $0.80 below body bottom
        if w_low <= bottom - 0.80:
            pts.append(MarkedLevel(label="SSL Sweep Wick Low", price=w_low, role="LIQUIDITY_SWEEP", color=color))

        # Strictly sort High -> Low like a clean institutional price ladder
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

        window = candles_5m[-9:-1]  # Last 8 closed 5m candles (~40 mins)
        b_hi = max(max(c["open"], c["close"]) for c in window)
        b_lo = min(min(c["open"], c["close"]) for c in window)
        m5_span = b_hi - b_lo
        main_span = max(main_top - main_bottom, 1.0)

        bulls = sum(1 for c in window if c["close"] >= c["open"])
        bears = sum(1 for c in window if c["close"] < c["open"])

        # Strict criteria so it appears SOMETIMES, not always:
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
        date_label = datetime.now(PKT_TZ).strftime("%a, %d %b %Y • PKT")

        # Fetch live multi-TF candles
        c_4h = live_market.get_intraday_candles("4h", limit=14)
        c_1h_all = live_market.get_intraday_candles("1h", limit=24)
        c_15m_all = live_market.get_intraday_candles("15m", limit=60)
        c_5m_all = live_market.get_intraday_candles("5m", limit=24)

        # Daily reset filter for 1H (today's session leg)
        c_1h_today = [c for c in c_1h_all if c["time_ms"] >= today_ms]
        if len(c_1h_today) < 4:
            c_1h_today = c_1h_all[-8:] if len(c_1h_all) >= 8 else c_1h_all

        # Current active LTF intraday dealing box (last 10 closed 15m candles = ~2.5h active session box, never stale 6h old dumps)
        c_15m_today = [c for c in c_15m_all if c["time_ms"] >= today_ms]
        if len(c_15m_today) >= 11:
            c_15m_active = c_15m_today[-11:]
        elif len(c_15m_today) >= 6:
            c_15m_active = c_15m_today
        else:
            c_15m_active = c_15m_all[-11:] if len(c_15m_all) >= 11 else c_15m_all

        # Build 4H (broader HTF structure - slightly wider)
        h4_multi = cls._build_dynamic_points(c_4h[-10:] if len(c_4h) >= 10 else c_4h, "4H HTF", "RED", current_price)
        h1_pts = cls._build_dynamic_points(c_1h_today, "1H Today", "RED", current_price)
        ltf_pts = cls._build_dynamic_points(c_15m_active, "30M / 15M / 5M", "WHITE", current_price)

        # Check if 1H shares the active range with 30M/15M/5M (within $2.50)
        shares_1h = (
            abs(h1_pts.range_top - ltf_pts.range_top) <= 2.50
            and abs(h1_pts.range_bottom - ltf_pts.range_bottom) <= 2.50
        )

        if shares_1h:
            ltf_pts.timeframe = "1H / 30M / 15M / 5M (Shared Today)"
            h1_separate = None
        else:
            ltf_pts.timeframe = "30M / 15M / 5M (Active Intraday Box)"
            h1_separate = h1_pts

        # Conditional 5M Internal Box (SOMETIMES only!)
        m5_internal = cls._detect_conditional_5m_internal(c_5m_all, ltf_pts.range_top, ltf_pts.range_bottom, current_price)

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
            rules_applied=[
                f"Daily Fresh Ranges for {date_label} (Old lines cleared).",
                "5M, 15M, 30M share the same main dealing box (and 1H when aligned); 4H provides macro context.",
                "5M Internal Box appears only when an active tighter consolidation forms inside the main box."
            ]
        )


range_engine = RangeEngine()
