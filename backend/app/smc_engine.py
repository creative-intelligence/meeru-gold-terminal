from typing import List
from pydantic import BaseModel

from .live_market import live_market


class DealingRange(BaseModel):
    range_high: float
    range_low: float
    equilibrium_50: float
    premium_zone_start: float
    discount_zone_start: float
    current_location: str
    is_mid_range_chop: bool


class PointOfInterest(BaseModel):
    id: str
    poi_type: str  # "ORDER_BLOCK", "BREAKER_BLOCK", "FAIR_VALUE_GAP"
    direction: str  # "BULLISH_DEMAND", "BEARISH_SUPPLY"
    timeframe: str = "4H"
    priority_rank: int = 4  # 4=4H, 3=1H, 2=30M, 1=15M
    price_high: float
    price_low: float
    taps_count: int
    depth_quality: str  # "FRESH_PRIME", "TESTED_SOLID", "DEPLETED_VULNERABLE"
    is_active: bool


class SMCEngine:
    """
    Dynamic SMC Engine enforcing higher-timeframe priority for both Order Blocks and FVGs
    (4H > 1H > 30M > 15M).
    """

    @staticmethod
    def calculate_dealing_range(high: float, low: float, current_price: float) -> DealingRange:
        eq = (high + low) / 2.0
        range_span = max(high - low, 0.01)
        prem_start = low + (range_span * 0.70)
        disc_start = low + (range_span * 0.30)

        if current_price >= prem_start:
            loc, is_chop = "PREMIUM", False
        elif current_price <= disc_start:
            loc, is_chop = "DISCOUNT", False
        else:
            loc, is_chop = "EQUILIBRIUM_NO_TRADE", True

        return DealingRange(
            range_high=round(high, 2),
            range_low=round(low, 2),
            equilibrium_50=round(eq, 2),
            premium_zone_start=round(prem_start, 2),
            discount_zone_start=round(disc_start, 2),
            current_location=loc,
            is_mid_range_chop=is_chop,
        )

    @staticmethod
    def get_active_pois(current_price: float) -> List[PointOfInterest]:
        tf_configs = [
            ("4H", live_market.get_intraday_candles("4h", limit=24), 4, 8.0, 2.0),
            ("1H", live_market.get_intraday_candles("1h", limit=24), 3, 5.0, 1.2),
            ("30M", live_market.get_intraday_candles("30m", limit=28), 2, 3.5, 0.9),
            ("15M", live_market.get_intraday_candles("15m", limit=32), 1, 2.5, 0.7),
        ]
        pois: List[PointOfInterest] = []

        for tf_name, raw, rank, min_ob_disp, min_fvg_gap in tf_configs:
            candles = raw[:-1] if len(raw) > 4 else raw
            if len(candles) < 4:
                continue

            # FVGs (3-candle imbalance, prioritized by larger TF)
            for i in range(len(candles) - 2, 0, -1):
                c_prev, c_next = candles[i - 1], candles[i + 1]
                after = candles[i + 2:]
                if c_next["high"] < c_prev["low"] and (c_prev["low"] - c_next["high"]) >= min_fvg_gap:
                    hi, lo = round(c_prev["low"], 2), round(c_next["high"], 2)
                    taps = sum(1 for c in after if c["high"] >= lo and c["low"] <= hi)
                    mitigated = any(c["close"] > hi for c in after) or current_price > hi
                    pois.append(PointOfInterest(
                        id=f"fvg_{tf_name}_s_{i}",
                        poi_type="FAIR_VALUE_GAP",
                        direction="BEARISH_SUPPLY",
                        timeframe=tf_name,
                        priority_rank=rank,
                        price_high=hi,
                        price_low=lo,
                        taps_count=taps,
                        depth_quality="DEPLETED_VULNERABLE" if mitigated else "TESTED_SOLID" if taps >= 2 else "FRESH_PRIME",
                        is_active=not mitigated,
                    ))
                elif c_next["low"] > c_prev["high"] and (c_next["low"] - c_prev["high"]) >= min_fvg_gap:
                    hi, lo = round(c_next["low"], 2), round(c_prev["high"], 2)
                    taps = sum(1 for c in after if c["low"] <= hi and c["high"] >= lo)
                    mitigated = any(c["close"] < lo for c in after) or current_price < lo
                    pois.append(PointOfInterest(
                        id=f"fvg_{tf_name}_d_{i}",
                        poi_type="FAIR_VALUE_GAP",
                        direction="BULLISH_DEMAND",
                        timeframe=tf_name,
                        priority_rank=rank,
                        price_high=hi,
                        price_low=lo,
                        taps_count=taps,
                        depth_quality="DEPLETED_VULNERABLE" if mitigated else "TESTED_SOLID" if taps >= 2 else "FRESH_PRIME",
                        is_active=not mitigated,
                    ))

            # Order Blocks
            for i in range(len(candles) - 2, 0, -1):
                cur, nxt = candles[i], candles[i + 1]
                cur_body, nxt_body = abs(cur["close"] - cur["open"]), abs(nxt["close"] - nxt["open"])
                after = candles[i + 2:]
                if cur["close"] > cur["open"] and nxt["close"] < nxt["open"] and nxt_body >= max(cur_body * 1.1, min_ob_disp):
                    hi, lo = round(cur["high"], 2), round(min(cur["open"], cur["close"]), 2)
                    taps = sum(1 for c in after if c["high"] >= lo and c["low"] <= hi)
                    mitigated = current_price > hi or any(c["close"] > hi for c in after)
                    pois.append(PointOfInterest(
                        id=f"ob_{tf_name}_s_{i}",
                        poi_type="BREAKER_BLOCK" if mitigated else "ORDER_BLOCK",
                        direction="BEARISH_SUPPLY",
                        timeframe=tf_name,
                        priority_rank=rank,
                        price_high=hi,
                        price_low=lo,
                        taps_count=taps,
                        depth_quality="DEPLETED_VULNERABLE" if mitigated or taps >= 4 else "TESTED_SOLID" if taps >= 2 else "FRESH_PRIME",
                        is_active=not mitigated and taps < 4,
                    ))
                elif cur["close"] < cur["open"] and nxt["close"] > nxt["open"] and nxt_body >= max(cur_body * 1.1, min_ob_disp):
                    hi, lo = round(max(cur["open"], cur["close"]), 2), round(cur["low"], 2)
                    taps = sum(1 for c in after if c["low"] <= hi and c["high"] >= lo)
                    mitigated = current_price < lo or any(c["close"] < lo for c in after)
                    pois.append(PointOfInterest(
                        id=f"ob_{tf_name}_d_{i}",
                        poi_type="BREAKER_BLOCK" if mitigated else "ORDER_BLOCK",
                        direction="BULLISH_DEMAND",
                        timeframe=tf_name,
                        priority_rank=rank,
                        price_high=hi,
                        price_low=lo,
                        taps_count=taps,
                        depth_quality="DEPLETED_VULNERABLE" if mitigated or taps >= 4 else "TESTED_SOLID" if taps >= 2 else "FRESH_PRIME",
                        is_active=not mitigated and taps < 4,
                    ))

        active_pois = [p for p in pois if p.is_active]
        active_pois.sort(key=lambda p: (p.priority_rank, 1 if p.depth_quality == "FRESH_PRIME" else 0, p.price_high), reverse=True)
        return active_pois[:10]


smc_engine = SMCEngine()
