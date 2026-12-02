"""Pure, testable implementations of Meraj's rules (no network, no globals)."""
from __future__ import annotations
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from .clock import PKT_TZ

GRADE_ORDER = {"B": 0, "A": 1, "A_PLUS": 2}

# Kill zones in PKT (course L02): (start_hour, end_hour, name)
KILL_ZONES: List[Tuple[int, int, str]] = [
    (6, 10, "ASIAN_KZ"),
    (12, 15, "LONDON_OPEN_KZ"),
    (17, 20, "NEW_YORK_OPEN_KZ"),   # best 3 hours
    (20, 22, "LONDON_CLOSE_KZ"),
]


def session_info(dt_pkt: datetime) -> Dict[str, Any]:
    """Which kill zone (if any) we are in. Outside kill zones: low volatility, only A+ setups are allowed."""
    h = dt_pkt.hour + dt_pkt.minute / 60.0
    for start, end, name in KILL_ZONES:
        if start <= h < end:
            return {"name": name, "in_kill_zone": True, "best_window": name == "NEW_YORK_OPEN_KZ"}
    return {"name": "OFF_KILL_ZONE", "in_kill_zone": False, "best_window": False}


def market_open(dt_utc: datetime) -> bool:
    """Spot gold: closed from Friday ~21:55 UTC to Sunday ~22:00 UTC."""
    wd, hm = dt_utc.weekday(), dt_utc.hour * 60 + dt_utc.minute
    if wd == 5:
        return False
    if wd == 4 and hm >= 21 * 60 + 55:
        return False
    if wd == 6 and hm < 22 * 60:
        return False
    return True


def friday_entry_blocked(dt_pkt: datetime, last_entry_hour: int) -> bool:
    """Friday: no new entries late in the day (never carry a trade/limit order into the weekend)."""
    return dt_pkt.weekday() == 4 and dt_pkt.hour >= last_entry_hour


def _overlap(a_lo: float, a_hi: float, b_lo: float, b_hi: float) -> bool:
    return a_lo <= b_hi and b_lo <= a_hi


def grade_poi(poi: Optional[Any], key_points: List[Any], direction: str, htf_aligned: bool = False) -> Tuple[str, List[str]]:
    """A+ = 4H OB, or a trend-continuation OB/HB (4H/1H/30M) inside an already-aligned BEARISH/BULLISH trend.
    A = 1H FVG / 4H S/R. B = range edge only ('risky setup' = half lot)."""
    if poi is None:
        return "B", ["Range edge only - no HTF order block (risky, half lot)"]
    side = "SUPPLY" if direction == "SELL" else "DEMAND"
    kind = poi.kind
    tf = getattr(poi, "timeframe", "")
    is_ob = kind.startswith("OB_") or kind.startswith("HB_")
    is_fvg = kind.startswith("FVG_")

    def has_overlap(prefix: str) -> bool:
        return any(
            kp.kind == f"{prefix}{side}" and kp.timeframe in ("4H", "1H") and _overlap(kp.zone_low, kp.zone_high, poi.zone_low, poi.zone_high)
            for kp in key_points
        )

    if tf == "4H" and is_ob:
        notes = ["4H Order Block"]
        if has_overlap("FVG_"):
            notes.append("+ overlapping FVG (strongest)")
        return "A_PLUS", notes
    if htf_aligned and is_ob and tf in ("4H", "1H", "30M") and kind.endswith(side):
        return "A_PLUS", [f"{tf} trend-continuation OB/HB inside aligned {direction} trend"]
    if tf == "4H" and is_fvg and has_overlap("OB_"):
        return "A_PLUS", ["4H FVG overlapping an Order Block"]
    if tf in ("4H", "1H") and (is_ob or is_fvg):
        return "A", [f"{tf} {'Order Block' if is_ob else 'FVG'}"]
    if tf == "4H":
        return "A", ["4H major S/R pivot"]
    return "B", [f"{tf} {kind} only (risky, half lot)"]


def detect_range_break(closed_15m: List[Dict[str, float]], top: float, bottom: float, lookback: int = 8) -> Optional[str]:
    """Meraj: a range is broken only when a candle CLOSES outside it. Returns 'DOWN', 'UP' or None."""
    recent = closed_15m[-lookback:]
    if not recent or top <= bottom:
        return None
    last_close = recent[-1]["close"]
    if any(c["close"] < bottom for c in recent) and last_close <= top:
        return "DOWN" if last_close <= bottom + 4.0 else None
    if any(c["close"] > top for c in recent) and last_close >= bottom:
        return "UP" if last_close >= top - 4.0 else None
    return None


def lot_for(grade: str, is_reload: bool, completed_trades: int, beginner_count: int = 40) -> float:
    lot = 0.005 if (grade == "B" or is_reload) else 0.01
    return min(lot, 0.01)   # beginners (first 40 trades) and this tool never exceed 0.01
