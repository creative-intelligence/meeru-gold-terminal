from typing import List
from pydantic import BaseModel

from .live_market import live_market


class DealingRange(BaseModel):
    range_high: float
    range_low: float
    equilibrium_50: float
    premium_zone_start: float  # Top 30%
    discount_zone_start: float  # Bottom 30%
    current_location: str  # "PREMIUM", "DISCOUNT", "EQUILIBRIUM_NO_TRADE"
    is_mid_range_chop: bool


class PointOfInterest(BaseModel):
    id: str
    poi_type: str  # "ORDER_BLOCK", "BREAKER_BLOCK", "FAIR_VALUE_GAP"
    direction: str  # "BULLISH_DEMAND", "BEARISH_SUPPLY"
    price_high: float
    price_low: float
    taps_count: int
    depth_quality: str  # "FRESH_PRIME", "TESTED_SOLID", "DEPLETED_VULNERABLE"
    is_active: bool


class SMCEngine:
    """
    100% Dynamic Smart Money Concepts (SMC) & Meiraj Range Engine.
    Calculates Dealing Range and active Supply/Demand Order Blocks directly from live candles.
    """

    @staticmethod
    def calculate_dealing_range(high: float, low: float, current_price: float) -> DealingRange:
        eq = (high + low) / 2.0
        range_span = max(high - low, 0.01)

        prem_start = low + (range_span * 0.70)
        disc_start = low + (range_span * 0.30)

        if current_price >= prem_start:
            loc = "PREMIUM"
            is_chop = False
        elif current_price <= disc_start:
            loc = "DISCOUNT"
            is_chop = False
        else:
            loc = "EQUILIBRIUM_NO_TRADE"
            is_chop = True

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
        c1h = live_market.get_intraday_candles("1h", limit=24)
        c15m = live_market.get_intraday_candles("15m", limit=32)
        candles = c1h[:-1] if len(c1h) > 6 else c15m[:-1]
        pois: List[PointOfInterest] = []

        if len(candles) >= 3:
            # Scan backwards for real Supply Order Blocks (last green candle before red displacement)
            # and Demand Order Blocks (last red candle before green displacement)
            supply_idx = 0
            demand_idx = 0
            for i in range(len(candles) - 2, 0, -1):
                cur = candles[i]
                nxt = candles[i + 1]
                cur_body = abs(cur["close"] - cur["open"])
                nxt_body = abs(nxt["close"] - nxt["open"])

                # Bearish Supply OB
                if cur["close"] > cur["open"] and nxt["close"] < nxt["open"] and nxt_body > cur_body * 1.1 and supply_idx < 2:
                    supply_idx += 1
                    hi, lo = round(cur["high"], 2), round(cur["low"], 2)
                    after = candles[i + 2:]
                    taps = sum(1 for c in after if c["high"] >= lo and c["low"] <= hi)
                    mitigated = current_price > hi
                    quality = "DEPLETED_VULNERABLE" if mitigated or taps >= 4 else "TESTED_SOLID" if taps >= 2 else "FRESH_PRIME"
                    pois.append(PointOfInterest(
                        id=f"ob_supply_{supply_idx}",
                        poi_type="BREAKER_BLOCK" if mitigated else "ORDER_BLOCK",
                        direction="BEARISH_SUPPLY",
                        price_high=hi,
                        price_low=lo,
                        taps_count=taps,
                        depth_quality=quality,
                        is_active=not mitigated and taps < 4,
                    ))

                # Bullish Demand OB
                elif cur["close"] < cur["open"] and nxt["close"] > nxt["open"] and nxt_body > cur_body * 1.1 and demand_idx < 2:
                    demand_idx += 1
                    hi, lo = round(cur["high"], 2), round(cur["low"], 2)
                    after = candles[i + 2:]
                    taps = sum(1 for c in after if c["low"] <= hi and c["high"] >= lo)
                    mitigated = current_price < lo
                    quality = "DEPLETED_VULNERABLE" if mitigated or taps >= 4 else "TESTED_SOLID" if taps >= 2 else "FRESH_PRIME"
                    pois.append(PointOfInterest(
                        id=f"ob_demand_{demand_idx}",
                        poi_type="BREAKER_BLOCK" if mitigated else "ORDER_BLOCK",
                        direction="BULLISH_DEMAND",
                        price_high=hi,
                        price_low=lo,
                        taps_count=taps,
                        depth_quality=quality,
                        is_active=not mitigated and taps < 4,
                    ))

        return sorted(pois, key=lambda p: p.price_high, reverse=True)


smc_engine = SMCEngine()
