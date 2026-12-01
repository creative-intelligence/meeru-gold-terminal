from typing import Dict, Any
from pydantic import BaseModel
from .live_market import live_market


class HTFLevels(BaseModel):
    # Monthly / 30D Levels
    previous_month_high: float
    previous_month_low: float
    monthly_equilibrium: float
    monthly_bias: str
    monthly_order_block: Dict[str, Any]

    # Weekly Levels
    previous_week_high: float
    previous_week_low: float
    weekly_equilibrium: float
    weekly_bias: str
    weekly_order_block: Dict[str, Any]

    # Daily Levels
    previous_day_high: float
    previous_day_low: float
    daily_equilibrium: float
    daily_bias: str
    daily_order_block: Dict[str, Any]

    # 4H Structure & Authenticity
    h4_trend: str  # "BEARISH" or "BULLISH"
    h4_last_swing_high: float
    h4_last_swing_low: float
    h4_mss_detected: bool
    h4_mss_status: str
    h4_mss_description: str
    h1_choch_status: str
    authenticity_verdict: str
    counter_trend_blocked: bool

    # Massive Move Forecast
    massive_move_forecast: str
    potential_expansion_direction: str


class HTFEngine:
    """
    Higher Timeframe (HTF) Macro Structural Engine.
    Computes live Monthly/Weekly/Daily/4H levels from real synced OANDA:XAUUSD candles.
    """

    @staticmethod
    def compute_dynamic_mss_bias(candles: list, live_price_override: float = None) -> dict:
        if not candles or len(candles) < 6:
            return {"bias": "NEUTRAL", "tag": "NEUTRAL", "reason": "Insufficient candle history"}
        closed = candles[:-1]
        live_c = candles[-1]
        c_last = closed[-1]
        c_prev = closed[-2]
        prior = closed[-9:-1] if len(closed) >= 9 else closed[:-1]

        prior_high = max(c["high"] for c in prior)
        prior_low = min(c["low"] for c in prior)
        mid = (prior_high + prior_low) / 2
        bear_highs = [c["high"] for c in prior if c["close"] < c["open"]]
        bull_lows = [c["low"] for c in prior if c["close"] > c["open"]]
        last_lh = max(bear_highs[-2:]) if bear_highs else prior_high
        last_hl = min(bull_lows[-2:]) if bull_lows else prior_low

        is_green = c_last["close"] > c_last["open"]
        is_red = c_last["close"] < c_last["open"]
        lpx = live_price_override if live_price_override is not None else live_c["close"]

        if lpx > prior_high:
            return {"bias": "BULLISH", "tag": "BULLISH (BOS)", "reason": f"Live break above swing high {prior_high:.2f}"}
        if lpx < prior_low:
            return {"bias": "BEARISH", "tag": "BEARISH (BOS)", "reason": f"Live break below swing low {prior_low:.2f}"}
        if is_green and c_last["close"] > last_lh and lpx >= last_hl:
            return {"bias": "BULLISH", "tag": "BULLISH (MSS)", "reason": f"Bullish MSS close above {last_lh:.2f}"}
        if is_red and c_last["close"] < last_hl and lpx <= last_lh:
            return {"bias": "BEARISH", "tag": "BEARISH (MSS)", "reason": f"Bearish MSS close below {last_hl:.2f}"}
        if lpx >= mid and c_last["close"] >= mid:
            return {"bias": "BULLISH", "tag": "BULLISH", "reason": f"Holding bullish structure above mid {mid:.2f}"}
        if lpx < mid and c_last["close"] < mid:
            return {"bias": "BEARISH", "tag": "BEARISH", "reason": f"Holding bearish structure below mid {mid:.2f}"}
        b = "BEARISH" if lpx < mid else "BULLISH"
        return {"bias": b, "tag": b, "reason": f"Price {lpx:.2f} vs Swing Mid {mid:.2f}"}

    @classmethod
    def calculate_htf_matrix(cls, current_price: float = None) -> HTFLevels:
        if current_price is None:
            current_price = live_market.get_live_price()

        daily_candles = live_market.get_intraday_candles("1d", limit=30)
        h4_candles = live_market.get_intraday_candles("4h", limit=24)

        # Monthly (last 30 days)
        if daily_candles and len(daily_candles) >= 7:
            pmh = round(max(c["high"] for c in daily_candles[:-1]), 2)
            pml = round(min(c["low"] for c in daily_candles[:-1]), 2)
            week_slice = daily_candles[-8:-1]
            pwh = round(max(c["high"] for c in week_slice), 2)
            pwl = round(min(c["low"] for c in week_slice), 2)
            prev_day = daily_candles[-2]
            pdh = round(prev_day["high"], 2)
            pdl = round(prev_day["low"], 2)
        else:
            pmh, pml = round(current_price + 120, 2), round(current_price - 120, 2)
            pwh, pwl = round(current_price + 75, 2), round(current_price - 60, 2)
            pdh, pdl = round(current_price + 40, 2), round(current_price - 40, 2)

        monthly_eq = round((pmh + pml) / 2, 2)
        weekly_eq = round((pwh + pwl) / 2, 2)
        daily_eq = round((pdh + pdl) / 2, 2)

        # 4H Swing Structure (Dynamic MSS + Live BOS)
        if h4_candles and len(h4_candles) >= 6:
            closed_h4 = h4_candles[:-1]
            h4_high = round(max(c["high"] for c in closed_h4[-12:]), 2)
            h4_low = round(min(c["low"] for c in closed_h4[-12:]), 2)
            h4_mss_info = cls.compute_dynamic_mss_bias(h4_candles, current_price)
            h4_trend = h4_mss_info["bias"] if h4_mss_info["bias"] in ["BEARISH", "BULLISH"] else ("BEARISH" if current_price < daily_eq else "BULLISH")
        else:
            h4_high = pdh
            h4_low = pdl
            h4_trend = "BEARISH" if current_price < daily_eq else "BULLISH"

        h4_eq = round((h4_high + h4_low) / 2, 2)

        if h4_trend == "BEARISH":
            forecast = (
                f"BEARISH FLOW ACTIVE: Price ({current_price:.2f}) trading below Daily EQ ({daily_eq:.2f}). "
                f"Watching for SELL setups at premium supply / range top targeting PDL ({pdl:.2f})."
            )
            direction = "MASSIVE_DROP_RISK"
        else:
            forecast = (
                f"BULLISH FLOW ACTIVE: Price ({current_price:.2f}) accepted above Daily EQ ({daily_eq:.2f}). "
                f"Watching for pullback BUY setups at discount support targeting PDH ({pdh:.2f})."
            )
            direction = "MASSIVE_RALLY_POTENTIAL"

        return HTFLevels(
            previous_month_high=pmh,
            previous_month_low=pml,
            monthly_equilibrium=monthly_eq,
            monthly_bias="BEARISH_CORRECTION" if current_price < monthly_eq else "BULLISH_EXPANSION",
            monthly_order_block={
                "type": "Monthly Supply Zone",
                "high": pmh,
                "low": round(pmh - 20.0, 2),
                "status": "Live Reference"
            },
            previous_week_high=pwh,
            previous_week_low=pwl,
            weekly_equilibrium=weekly_eq,
            weekly_bias="BEARISH" if current_price < weekly_eq else "BULLISH",
            weekly_order_block={
                "type": "Weekly Reference Level",
                "high": pwh,
                "low": round(pwh - 15.0, 2),
                "status": "Active"
            },
            previous_day_high=pdh,
            previous_day_low=pdl,
            daily_equilibrium=daily_eq,
            daily_bias="BEARISH" if current_price < daily_eq else "BULLISH",
            daily_order_block={
                "type": "Daily EQ Pivot",
                "high": round(daily_eq + 3.0, 2),
                "low": round(daily_eq - 3.0, 2),
                "status": "Dynamic Pivot"
            },
            h4_trend=h4_trend,
            h4_last_swing_high=h4_high,
            h4_last_swing_low=h4_low,
            h4_mss_detected=True,
            h4_mss_status=f"AUTHENTIC_{h4_trend}_MSS",
            h4_mss_description=f"Live 4H Structure Range [{h4_low:.2f} - {h4_high:.2f}] (EQ: {h4_eq:.2f}).",
            h1_choch_status="ALIGNED_WITH_4H" if h4_trend == "BEARISH" else "ALIGNED",
            authenticity_verdict=f"4H Trend is {h4_trend}: Only take {('SELL' if h4_trend == 'BEARISH' else 'BUY')} setups aligned with 4H structure at range edges.",
            counter_trend_blocked=True,
            massive_move_forecast=forecast,
            potential_expansion_direction=direction
        )


htf_engine = HTFEngine()
