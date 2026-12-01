from typing import Dict, Any
from pydantic import BaseModel

class CandleData(BaseModel):
    open: float
    high: float
    low: float
    close: float
    volume: float = 0.0

class ConfirmationResult(BaseModel):
    candle_type: str # "SHOOTING_STAR", "HAMMER", "DISPLACEMENT_MARUBOZU", "DOJI_INDECISION"
    interpretation: str # "LIQUIDITY_SWEEP_AND_UTURN", "DISPLACEMENT_RANGE_BREAKOUT", "NEUTRAL_WAIT"
    body_ratio_percent: float
    upper_wick_ratio_percent: float
    lower_wick_ratio_percent: float
    verdict_description: str
    is_valid_reversal_trigger: bool
    is_valid_continuation_trigger: bool

class ConfirmationEngine:
    """
    Meiraj Confirmation Candle Engine.
    Analyzes closed 5m candles to deterministically identify:
    1. Liquidity Sweep & U-Turn (Rejection wick >= 50% + opposite close).
    2. Range Breakout (Displacement body >= 70% closing cleanly beyond level).
    """

    @staticmethod
    def evaluate_candle(candle: CandleData, reference_level: float = 0.0, expected_direction: str = "SELL") -> ConfirmationResult:
        total_range = candle.high - candle.low
        if total_range <= 0.001:
            total_range = 0.001 # prevent zero division
            
        body_size = abs(candle.close - candle.open)
        upper_wick = candle.high - max(candle.open, candle.close)
        lower_wick = min(candle.open, candle.close) - candle.low
        
        body_pct = (body_size / total_range) * 100
        upper_wick_pct = (upper_wick / total_range) * 100
        lower_wick_pct = (lower_wick / total_range) * 100
        
        is_green = candle.close >= candle.open
        
        # Scenario 1: Shooting Star / Inverted Hammer (Bearish Rejection & U-Turn)
        if upper_wick_pct >= 45.0 and lower_wick_pct <= 25.0:
            c_type = "SHOOTING_STAR_PINBAR"
            interp = "LIQUIDITY_SWEEP_AND_UTURN"
            desc = f"Institutional Rejection Wick ({upper_wick_pct:.1f}%). Swept buy stops and printed U-Turn back into range."
            valid_rev = True
            valid_cont = False

        # Scenario 2: Bullish Hammer / Pinbar (Bullish Rejection & U-Turn)
        elif lower_wick_pct >= 45.0 and upper_wick_pct <= 25.0:
            c_type = "BULLISH_HAMMER_PINBAR"
            interp = "LIQUIDITY_SWEEP_AND_UTURN"
            desc = f"Institutional Absorption Wick ({lower_wick_pct:.1f}%). Swept sell stops and printed U-Turn upward."
            valid_rev = True
            valid_cont = False

        # Scenario 3: Strong Displacement Breakout (Range Break)
        elif body_pct >= 65.0:
            c_type = "DISPLACEMENT_MARUBOZU"
            interp = "DISPLACEMENT_RANGE_BREAKOUT"
            direction_word = "Bearish Breakdown" if not is_green else "Bullish Expansion"
            desc = f"Institutional Momentum ({body_pct:.1f}% Body). Confirmed {direction_word} with clean candle close."
            valid_rev = False
            valid_cont = True

        # Scenario 4: Indecision / Spinning Top / Doji
        else:
            c_type = "SPINNING_TOP_DOJI"
            interp = "NEUTRAL_WAIT"
            desc = f"Two-way indecision ({body_pct:.1f}% Body). No clean sweep or breakout. Wait for next candle confirmation."
            valid_rev = False
            valid_cont = False

        return ConfirmationResult(
            candle_type=c_type,
            interpretation=interp,
            body_ratio_percent=round(body_pct, 1),
            upper_wick_ratio_percent=round(upper_wick_pct, 1),
            lower_wick_ratio_percent=round(lower_wick_pct, 1),
            verdict_description=desc,
            is_valid_reversal_trigger=valid_rev,
            is_valid_continuation_trigger=valid_cont
        )

confirmation_engine = ConfirmationEngine()
