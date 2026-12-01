from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any
from pydantic import BaseModel

from .live_market import live_market


class LiquidityPool(BaseModel):
    id: str
    pool_type: str  # "BSL" or "SSL"
    name: str
    price_level: float
    is_swept: bool
    swept_by_price: float = 0.0
    status: str  # "ACTIVE_UNSWEPT_MAGNET", "SWEPT_REVERSAL_TRIGGERED", "DEPLETED"


class SweepCycleProtocol(BaseModel):
    current_phase: str
    phase_title: str
    initial_scalp_range: str
    initial_scalp_status: str
    midrange_reload_level: float
    is_half_risk_reload_active: bool
    recommended_lot_size: float
    macro_target_poi: str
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
    100% Real-Time Dynamic Liquidity Engine for BSL and SSL.
    Computes live 4H / 1H / 15M swing pools and actual 5M sweep events from market candles.
    """

    @staticmethod
    def map_liquidity(current_price: float) -> LiquidityStatus:
        c4h = live_market.get_intraday_candles("4h", limit=12)
        c1h = live_market.get_intraday_candles("1h", limit=24)
        c15m = live_market.get_intraday_candles("15m", limit=32)
        c5m = live_market.get_intraday_candles("5m", limit=24)

        def _swing_high(candles: List[Dict[str, float]], default: float) -> float:
            return round(max(c["high"] for c in candles), 2) if candles else round(default, 2)

        def _swing_low(candles: List[Dict[str, float]], default: float) -> float:
            return round(min(c["low"] for c in candles), 2) if candles else round(default, 2)

        h4_hi = _swing_high(c4h[:-1] if len(c4h) > 1 else c4h, current_price + 20)
        h4_lo = _swing_low(c4h[:-1] if len(c4h) > 1 else c4h, current_price - 20)
        h1_hi = _swing_high(c1h[:-1] if len(c1h) > 1 else c1h, current_price + 10)
        h1_lo = _swing_low(c1h[:-1] if len(c1h) > 1 else c1h, current_price - 10)
        m15_hi = _swing_high(c15m[:-2] if len(c15m) > 2 else c15m, current_price + 5)
        m15_lo = _swing_low(c15m[:-2] if len(c15m) > 2 else c15m, current_price - 5)

        recent_5m = c5m[-6:-1] if len(c5m) > 6 else c5m
        recent_5m_hi = max((c["high"] for c in recent_5m), default=current_price)
        recent_5m_lo = min((c["low"] for c in recent_5m), default=current_price)
        recent_5m_close = recent_5m[-1]["close"] if recent_5m else current_price

        def _make_bsl(pid: str, name: str, lvl: float) -> LiquidityPool:
            swept = recent_5m_hi >= lvl and recent_5m_close < lvl
            return LiquidityPool(
                id=pid,
                pool_type="BSL",
                name=name,
                price_level=lvl,
                is_swept=swept,
                swept_by_price=round(recent_5m_hi, 2) if swept else 0.0,
                status="SWEPT_REVERSAL_TRIGGERED" if swept else "ACTIVE_UNSWEPT_MAGNET",
            )

        def _make_ssl(pid: str, name: str, lvl: float) -> LiquidityPool:
            swept = recent_5m_lo <= lvl and recent_5m_close > lvl
            return LiquidityPool(
                id=pid,
                pool_type="SSL",
                name=name,
                price_level=lvl,
                is_swept=swept,
                swept_by_price=round(recent_5m_lo, 2) if swept else 0.0,
                status="SWEPT_REVERSAL_TRIGGERED" if swept else "ACTIVE_UNSWEPT_MAGNET",
            )

        bsl_pools = sorted(
            [
                _make_bsl("bsl_4h", "4H Swing High Liquidity", h4_hi),
                _make_bsl("bsl_1h", "1H Session High Liquidity", h1_hi),
                _make_bsl("bsl_15m", "15M Intraday High Ceiling", m15_hi),
            ],
            key=lambda p: p.price_level,
            reverse=True,
        )

        ssl_pools = sorted(
            [
                _make_ssl("ssl_15m", "15M Intraday Low Floor", m15_lo),
                _make_ssl("ssl_1h", "1H Session Low Liquidity", h1_lo),
                _make_ssl("ssl_4h", "4H Swing Low Liquidity", h4_lo),
            ],
            key=lambda p: p.price_level,
            reverse=True,
        )

        swept_bsl = any(p.is_swept for p in bsl_pools)
        swept_ssl = any(p.is_swept for p in ssl_pools)

        # Build live recent sweeps dynamically from actual closed 5M candles
        recent_sweeps: List[Dict[str, Any]] = []
        pkt_tz = timezone(timedelta(hours=5))
        for c in reversed(recent_5m):
            t_pkt = datetime.fromtimestamp(c["time_ms"] / 1000.0, tz=pkt_tz).strftime("%I:%M %p PKT") if c.get("time_ms") else "LIVE"
            if c["high"] >= m15_hi and c["close"] < m15_hi:
                recent_sweeps.append({
                    "level": round(c["high"], 2),
                    "type": "BSL",
                    "time": t_pkt,
                    "result": f"5M BSL Sweep Reject ({c['high']:.2f} ➔ {c['close']:.2f})",
                })
            elif c["low"] <= m15_lo and c["close"] > m15_lo:
                recent_sweeps.append({
                    "level": round(c["low"], 2),
                    "type": "SSL",
                    "time": t_pkt,
                    "result": f"5M SSL Sweep Reclaim ({c['low']:.2f} ➔ {c['close']:.2f})",
                })

        eq_mid = round((h1_hi + h1_lo) / 2.0, 2)
        if swept_bsl:
            summary = f"Live BSL Swept above {m15_hi:.2f}. Targeting lower SSL pools ({m15_lo:.2f} / {h1_lo:.2f})."
            phase = "PHASE_2_SCALP_REACTION"
            phase_title = "BSL Swept — Bearish Scalp Active"
            scalp_status = f"BSL wick rejection near {recent_5m_hi:.2f}"
            is_reload = abs(current_price - eq_mid) <= 3.0
            macro_target = f"1H SSL ({h1_lo:.2f}) & 4H Floor ({h4_lo:.2f})"
        elif swept_ssl:
            summary = f"Live SSL Swept below {m15_lo:.2f}. Targeting upper BSL pools ({m15_hi:.2f} / {h1_hi:.2f})."
            phase = "PHASE_2_SCALP_REACTION"
            phase_title = "SSL Swept — Bullish Scalp Active"
            scalp_status = f"SSL wick reclaim near {recent_5m_lo:.2f}"
            is_reload = abs(current_price - eq_mid) <= 3.0
            macro_target = f"1H BSL ({h1_hi:.2f}) & 4H Ceiling ({h4_hi:.2f})"
        else:
            summary = f"Scanning live pools: BSL Ceiling {m15_hi:.2f}/{h1_hi:.2f} | SSL Floor {m15_lo:.2f}/{h1_lo:.2f}."
            phase = "PHASE_1_SCANNING_POOLS"
            phase_title = "Waiting for Clean Liquidity Sweep"
            scalp_status = f"No confirmed sweep at {current_price:.2f}"
            is_reload = False
            macro_target = f"BSL {h1_hi:.2f} | SSL {h1_lo:.2f}"

        lot_size = 0.005 if is_reload else 0.01
        cycle = SweepCycleProtocol(
            current_phase=phase,
            phase_title=phase_title,
            initial_scalp_range="40 to 70 pips",
            initial_scalp_status=scalp_status,
            midrange_reload_level=eq_mid,
            is_half_risk_reload_active=is_reload,
            recommended_lot_size=lot_size,
            macro_target_poi=macro_target,
            protocol_instructions=f"Dynamic Mid-Range EQ: {eq_mid:.2f}. Wait for clean sweep at range extremes ({m15_lo:.2f}–{m15_hi:.2f}); use {lot_size} lot.",
        )

        return LiquidityStatus(
            active_bsl_pools=bsl_pools,
            active_ssl_pools=ssl_pools,
            recent_sweeps=recent_sweeps,
            is_bsl_swept_ready_for_sell=swept_bsl,
            is_ssl_swept_ready_for_buy=swept_ssl,
            sweep_summary=summary,
            sweep_cycle=cycle,
        )


liquidity_engine = LiquidityEngine()
