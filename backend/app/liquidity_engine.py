from typing import List, Dict, Any
from pydantic import BaseModel

class LiquidityPool(BaseModel):
    id: str
    pool_type: str # "BSL" (Buy-Side Liquidity) or "SSL" (Sell-Side Liquidity)
    name: str # e.g. "Asian High", "London Open Floor", "Equal Highs", "PDH", "PDL"
    price_level: float
    is_swept: bool
    swept_by_price: float = 0.0
    status: str # "ACTIVE_UNSWEPT_MAGNET", "SWEPT_REVERSAL_TRIGGERED", "DEPLETED"

class SweepCycleProtocol(BaseModel):
    """
    Meiraj Stream Rule:
    1. Primary Liquidity Sweep gives an initial 40 to 70 pip scalp reaction.
    2. Market then pulls back to mid-range / induced internal liquidity to reload.
    3. On secondary reload entry: Cut position size to HALF (0.005 Micro Lot / 50% Risk).
    4. Hold runner targeting the major opposing HTF POI / macro liquidity pool.
    """
    current_phase: str          # "PHASE_1_PRIMARY_SWEEP", "PHASE_2_SCALP_REACTION", "PHASE_3_MIDRANGE_RELOAD", "PHASE_4_HALF_RISK_RELOAD_ENTRY", "PHASE_5_MACRO_TARGET"
    phase_title: str
    initial_scalp_range: str    # "40 to 70 pips"
    initial_scalp_status: str   # "DELIVERED_61_PIPS" or "IN_PROGRESS"
    midrange_reload_level: float# Price level where secondary reload occurs
    is_half_risk_reload_active: bool
    recommended_lot_size: float # 0.01 for initial scalp, 0.005 for secondary reload
    macro_target_poi: str       # Major opposing POI (e.g. "Friday Low 3,616.15 & US Floor 3,608.63")
    protocol_instructions: str

class LiquidityStatus(BaseModel):
    active_bsl_pools: List[LiquidityPool]
    active_ssl_pools: List[LiquidityPool]
    recent_sweeps: List[Dict[str, Any]]
    is_bsl_swept_ready_for_sell: bool
    is_ssl_swept_ready_for_buy: bool
    sweep_summary: str
    sweep_cycle: SweepCycleProtocol

class LiquidityEngine:
    """
    Liquidity Engine for BSL and SSL.
    Meiraj Rule: Never enter without a confirmed Liquidity Sweep!
    Retail stops must be swept first before institutional order flow triggers reversals.
    """

    @staticmethod
    def map_liquidity(current_price: float) -> LiquidityStatus:
        bsl_pools = [
            LiquidityPool(
                id="bsl_1",
                pool_type="BSL",
                name="Asian Session High",
                price_level=3704.49,
                is_swept=False,
                status="ACTIVE_UNSWEPT_MAGNET"
            ),
            LiquidityPool(
                id="bsl_2",
                pool_type="BSL",
                name="London Session High / 1H High",
                price_level=3661.11,
                is_swept=False,
                status="ACTIVE_UNSWEPT_MAGNET"
            ),
            LiquidityPool(
                id="bsl_3",
                pool_type="BSL",
                name="Recent Lower High Peak",
                price_level=3646.35,
                is_swept=True,
                swept_by_price=3646.355,
                status="SWEPT_REVERSAL_TRIGGERED"
            ),
            LiquidityPool(
                id="bsl_4",
                pool_type="BSL",
                name="Equal Highs Ceiling",
                price_level=3633.52,
                is_swept=True,
                swept_by_price=3634.53,
                status="SWEPT_REVERSAL_TRIGGERED"
            )
        ]

        ssl_pools = [
            LiquidityPool(
                id="ssl_1",
                pool_type="SSL",
                name="US Session Low Floor",
                price_level=3608.63,
                is_swept=False,
                status="ACTIVE_UNSWEPT_MAGNET"
            ),
            LiquidityPool(
                id="ssl_2",
                pool_type="SSL",
                name="Friday Session Low",
                price_level=3616.15,
                is_swept=False,
                status="ACTIVE_UNSWEPT_MAGNET"
            ),
            LiquidityPool(
                id="ssl_3",
                pool_type="SSL",
                name="Double Bottom Equal Lows",
                price_level=3621.13,
                is_swept=False,
                status="ACTIVE_UNSWEPT_MAGNET"
            ),
            LiquidityPool(
                id="ssl_4",
                pool_type="SSL",
                name="Local Intraday Low",
                price_level=3625.03,
                is_swept=False,
                status="ACTIVE_UNSWEPT_MAGNET"
            )
        ]

        # Recent confirmed sweep summary
        swept_bsl = any(p.is_swept and p.status == "SWEPT_REVERSAL_TRIGGERED" for p in bsl_pools)
        swept_ssl = any(p.is_swept and p.status == "SWEPT_REVERSAL_TRIGGERED" for p in ssl_pools)

        summary = "BSL Swept at 3,646.35 and 3,634.53. Fuel generated to target lower SSL pools at 3,625.03 and 3,616.15."

        # Evaluate Meiraj Sweep Cycle & Half-Risk Reload state
        # In current market context: 3,646 sweep gave +61.2 pips drop to 3,631.88.
        # Now price is pulling back towards mid-range (3,635 - 3,638) for secondary reload.
        cycle = SweepCycleProtocol(
            current_phase="PHASE_3_MIDRANGE_RELOAD",
            phase_title="Mid-Range Secondary Reload in Progress",
            initial_scalp_range="40 to 70 pips",
            initial_scalp_status="Delivered +61.2 pips drop off 3,646.35 BSL sweep",
            midrange_reload_level=3636.50,
            is_half_risk_reload_active=True,
            recommended_lot_size=0.005,
            macro_target_poi="Friday Low SSL (3,616.15) & US Floor Order Block (3,608.63)",
            protocol_instructions="Initial 40-70 pip scalp move completed. On re-test of mid-range reload zone (3,636-3,638), reduce position size to HALF (0.005 micro lot) and ride the macro move to main SSL at 3,616.15."
        )

        return LiquidityStatus(
            active_bsl_pools=bsl_pools,
            active_ssl_pools=ssl_pools,
            recent_sweeps=[
                {"level": 3646.35, "type": "BSL", "time": "20:55 PKT", "result": "Inverted Hammer Reversal (+61.2 pips delivered)"},
                {"level": 3634.53, "type": "BSL", "time": "22:06 PKT", "result": "Shooting Star Reversal (+32 pips delivered)"}
            ],
            is_bsl_swept_ready_for_sell=swept_bsl,
            is_ssl_swept_ready_for_buy=swept_ssl,
            sweep_summary=summary,
            sweep_cycle=cycle
        )

liquidity_engine = LiquidityEngine()
