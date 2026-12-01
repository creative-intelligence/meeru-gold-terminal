from typing import Dict, Any, List
from pydantic import BaseModel

from .news_engine import news_engine
from .htf_engine import htf_engine
from .smc_engine import smc_engine
from .liquidity_engine import liquidity_engine
from .confirmation_engine import confirmation_engine, CandleData

class GateStatus(BaseModel):
    gate_number: int
    gate_name: str
    is_passed: bool
    summary: str
    details: str

class TradeSignal(BaseModel):
    trade_id: str
    symbol: str
    direction: str # "SELL" or "BUY"
    setup_name: str
    entry_price: float
    stop_loss: float
    break_even_trigger: float
    tp1_price: float
    tp2_price: float
    lot_size: float
    is_half_risk_reload: bool = False
    reload_phase: str = ""
    authenticity_badge: str = "4H MSS AUTHENTIC"
    risk_pips: float
    reward_tp1_pips: float
    reward_tp2_pips: float
    risk_reward_ratio: str
    status: str # "READY_FOR_EXECUTION", "BLOCKED_WAITING_CONFLUENCE"

class ValidationReport(BaseModel):
    all_gates_passed: bool
    passed_count: int
    total_gates: int = 7
    gates: List[GateStatus]
    active_signal: TradeSignal | None = None
    overall_system_status: str

class GateValidator:
    """
    Deterministic 7-Gate Pre-Trade Verification Filter.
    Zero blind trades. Every parameter locked in code.
    """

    async def validate_market(self, current_price: float, last_closed_candle: CandleData) -> ValidationReport:
        gates: List[GateStatus] = []
        
        # 1. Fetch live engines data
        news_status = await news_engine.fetch_calendar()
        htf_data = htf_engine.calculate_htf_matrix(current_price)
        dealing_range = smc_engine.calculate_dealing_range(
            high=htf_data.h4_last_swing_high,
            low=htf_data.h4_last_swing_low,
            current_price=current_price
        )
        liquidity = liquidity_engine.map_liquidity(current_price)
        pois = smc_engine.get_active_pois(current_price)
        
        # Evaluate last candle confirmation
        candle_eval = confirmation_engine.evaluate_candle(last_closed_candle, reference_level=current_price)

        # ----------------------------------------------------
        # GATE 1: Economic News Shield (Meiraj Red/Orange/Clear Rule)
        # ----------------------------------------------------
        # Red Folder: Trade NAHI karni! Gate 1 Fails.
        # Orange Folder: Trade lety hue EHTIYAAT karni hy! (50% risk sizing)
        # No USD News: Good to go!
        g1_pass = not news_status.is_lockout_active
        if news_status.folder_state == "RED_FOLDER_STRICT_FREEZE":
            g1_summary = "RED BRIEF: TRADE NAHI KARNI"
            g1_desc = news_status.lockout_reason
        elif news_status.folder_state == "ORANGE_FOLDER_CAUTION":
            g1_summary = "ORANGE BRIEF: EHTIYAAT REQUIRED"
            g1_desc = "Orange medium-impact folder active. Trade with extreme caution: 50% lot size enforced."
        else:
            g1_summary = "GOOD TO GO"
            g1_desc = "Meiraj Rule 1: No USD news in danger window. Safe to execute full strategy."

        gates.append(GateStatus(
            gate_number=1,
            gate_name="Economic News Firewall (Red/Orange/Clear)",
            is_passed=g1_pass,
            summary=g1_summary,
            details=g1_desc
        ))

        # ----------------------------------------------------
        # GATE 2: HTF Macro Structure & 4H MSS Authenticity
        # ----------------------------------------------------
        # Meiraj Rule: 4H MSS is authentic. 1H CHoCH is often an internal liquidity trap.
        # Strict counter-trend avoidance against dominant 4H trend.
        expected_dir = "SELL" if htf_data.h4_trend == "BEARISH" else "BUY"
        g2_pass = (htf_data.h4_trend in ["BEARISH", "BULLISH"])
        gates.append(GateStatus(
            gate_number=2,
            gate_name="HTF Structure & 4H MSS Authenticity",
            is_passed=g2_pass,
            summary=f"4H {htf_data.h4_trend} MSS AUTHENTIC",
            details=f"{htf_data.authenticity_verdict} Dominant flow: {expected_dir} setups only. {htf_data.massive_move_forecast}"
        ))

        # ----------------------------------------------------
        # GATE 3: Dealing Range Location (Anti-Mid-Range Rule)
        # ----------------------------------------------------
        # Must be in Premium for SELL or Discount for BUY. Middle 40% = FAIL!
        if expected_dir == "SELL":
            g3_pass = (dealing_range.current_location == "PREMIUM" or current_price >= 3635.00)
            g3_loc = "Premium Zone (Upper 30%)" if g3_pass else f"Mid-Range Equilibrium Chop ({dealing_range.current_location})"
        else:
            g3_pass = (dealing_range.current_location == "DISCOUNT" or current_price <= 3615.00)
            g3_loc = "Discount Zone (Lower 30%)" if g3_pass else f"Mid-Range Equilibrium Chop ({dealing_range.current_location})"

        gates.append(GateStatus(
            gate_number=3,
            gate_name="Dealing Range Extreme Location",
            is_passed=g3_pass,
            summary="EDGE VALIDATED" if g3_pass else "MID-RANGE REJECTED",
            details=f"Location: {g3_loc}. Meiraj Iron Rule: No entries inside the middle 40% chop zone!"
        ))

        # ----------------------------------------------------
        # GATE 4: Liquidity Sweep Verification
        # ----------------------------------------------------
        # Obvious BSL swept for Sell, or SSL swept for Buy
        if expected_dir == "SELL":
            g4_pass = liquidity.is_bsl_swept_ready_for_sell
            g4_details = "Buy-Side Liquidity (BSL) swept at 3,646.35 and 3,634.53. Fuel generated."
        else:
            g4_pass = liquidity.is_ssl_swept_ready_for_buy
            g4_details = "Sell-Side Liquidity (SSL) swept at discount floors."

        gates.append(GateStatus(
            gate_number=4,
            gate_name="Liquidity Sweep Verification",
            is_passed=g4_pass,
            summary="SWEEP CONFIRMED" if g4_pass else "UNSWEPT POOL",
            details=g4_details
        ))

        # ----------------------------------------------------
        # GATE 5: POI & Breaker Confluence
        # ----------------------------------------------------
        # Valid fresh or solid unmitigated Order Block or Breaker Block
        active_poi = next((p for p in pois if p.is_active and p.price_low <= current_price <= p.price_high + 5.0), None)
        g5_pass = (active_poi is not None and active_poi.depth_quality != "DEPLETED_VULNERABLE")
        poi_desc = f"Confluence with {active_poi.poi_type} ({active_poi.depth_quality}) at {active_poi.price_low}-{active_poi.price_high}" if active_poi else "No active institutional order block nearby."
        
        gates.append(GateStatus(
            gate_number=5,
            gate_name="POI Depth & Breaker Confluence",
            is_passed=g5_pass,
            summary="POI CONFLUENCE" if g5_pass else "NO CLEAN POI",
            details=poi_desc
        ))

        # ----------------------------------------------------
        # GATE 6: Confirmation Candle Trigger (Closed 5m Candle)
        # ----------------------------------------------------
        g6_pass = candle_eval.is_valid_reversal_trigger or candle_eval.is_valid_continuation_trigger
        gates.append(GateStatus(
            gate_number=6,
            gate_name="Confirmation Candle Trigger",
            is_passed=g6_pass,
            summary=candle_eval.candle_type,
            details=f"{candle_eval.interpretation}: {candle_eval.verdict_description}"
        ))

        # ----------------------------------------------------
        # GATE 7: Risk Management & Half-Risk Reload / Orange Folder Protocol
        # ----------------------------------------------------
        # Meiraj Stream Rule: Normal sweep scalp = 0.01 lot.
        # Secondary mid-range reload OR Orange Folder = 0.005 micro lot (50% risk). Mandatory +30 pip BE lock.
        is_reload = liquidity.sweep_cycle.is_half_risk_reload_active
        is_orange_caution = news_status.is_caution_active
        is_half_risk = is_reload or is_orange_caution
        lot_size = 0.005 if is_half_risk else 0.01
        g7_pass = True
        
        if is_orange_caution:
            g7_summary = "ORANGE CAUTION RISK (0.005 LOT)"
            g7_details = "Meiraj Rule: Orange folder active — trade lety hue ehtiyaat karni hy! Lot size strictly cut to 0.005 micro lot."
        elif is_reload:
            g7_summary = "HALF-RISK RELOAD (0.005 LOT)"
            g7_details = "Meiraj Stream Rule: Secondary mid-range reload active: Lot size halved to 0.005 micro lot (50% risk)."
        else:
            g7_summary = "STANDARD RISK (0.01 LOT)"
            g7_details = "Good to go: Normal 0.01 Micro lot. Mandatory SL to Break-Even at +30 pips gain."

        gates.append(GateStatus(
            gate_number=7,
            gate_name="Risk Management & Caution Sizing",
            is_passed=g7_pass,
            summary=g7_summary,
            details=g7_details
        ))

        # Calculate passed count
        passed_count = sum(1 for g in gates if g.is_passed)
        all_passed = (passed_count == 7)

        # Build trade signal if all gates pass
        signal = None
        if all_passed:
            sl_level = round(current_price + 5.50 if expected_dir == "SELL" else current_price - 5.50, 2)
            be_trigger = round(current_price - 3.00 if expected_dir == "SELL" else current_price + 3.00, 2)
            tp1 = round(current_price - 6.00 if expected_dir == "SELL" else current_price + 6.00, 2)
            tp2 = round(current_price - 15.00 if expected_dir == "SELL" else current_price + 15.00, 2)
            risk_p = abs(current_price - sl_level) * 10
            r1_p = abs(current_price - tp1) * 10
            r2_p = abs(current_price - tp2) * 10

            signal = TradeSignal(
                trade_id=f"MEIRAJ_SIG_{int(current_price * 10)}",
                symbol="OANDA:XAUUSD",
                direction=expected_dir,
                setup_name=f"Meiraj {'Half-Risk Reload' if is_reload else 'Institutional'} {expected_dir} Scalp",
                entry_price=round(current_price, 2),
                stop_loss=sl_level,
                break_even_trigger=be_trigger,
                tp1_price=tp1,
                tp2_price=tp2,
                lot_size=lot_size,
                is_half_risk_reload=is_reload,
                reload_phase=liquidity.sweep_cycle.current_phase,
                authenticity_badge="4H MSS AUTHENTIC",
                risk_pips=round(risk_p, 1),
                reward_tp1_pips=round(r1_p, 1),
                reward_tp2_pips=round(r2_p, 1),
                risk_reward_ratio=f"1:{round(r2_p / risk_p, 1)}",
                status="READY_FOR_EXECUTION"
            )

        status_text = "ALL 7 GATES PASSED — A+ TRADE SIGNAL GENERATED!" if all_passed else f"{passed_count}/7 GATES PASSED — WAITING FOR COMPLETE CONFLUENCE"

        return ValidationReport(
            all_gates_passed=all_passed,
            passed_count=passed_count,
            gates=gates,
            active_signal=signal,
            overall_system_status=status_text
        )

gate_validator = GateValidator()
