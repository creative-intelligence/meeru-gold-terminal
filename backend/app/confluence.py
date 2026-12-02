"""Confluence scoring: how many independent, institutionally-meaningful reasons support this exact trade?

Every factor is defined up-front from Meraj's rules, ICT/SMC concepts and well-known gold behaviour - the weights are NOT
fitted to backtest results. The backtester then measures whether higher scores really win more often (see
BACKTEST_REPORT.md); the minimum score used live is chosen on some history and validated on other history.

Factors (max 14 points):
  HTF alignment      30m + 15m structure agree with 4H/1H bias ................ 0-2
  POI quality        4H OB=3, 1H OB/FVG or 4H S/R=2, range edge only=0 ........ 0-3
  OB + FVG overlap   institutional imbalance inside the order block ............ 0-1
  Premium/Discount   sells from premium, buys from discount of the HTF range ... 0-1
  Daily bias         daily structure agrees ..................................... 0-1
  Weekly bias        weekly structure agrees .................................... 0-1
  Liquidity sweep    sweep took a real pool (previous day/week extreme or swing) 0-1
  Rejection candle   confirmation candle shows a real rejection wick ........... 0-1
  Kill zone          London / New York / Asian-open liquidity window ............. 0-1
  Calm entry         not entering right after a volatility spike ................. 0-1
  Reward:risk >= 2   Meraj's 1:2 ................................................. 0-1
"""
from __future__ import annotations
from typing import Any, Dict, List, Tuple


def _bias_ok(tag: str, direction: str) -> bool:
    t = (tag or "").upper()
    return ("BEAR" in t) if direction == "SELL" else ("BULL" in t)


def score_setup(direction: str, entry: float, ctx: Dict[str, Any]) -> Tuple[int, List[str], Dict[str, int]]:
    """Returns (score, human-readable reasons, per-factor points)."""
    pts: Dict[str, int] = {}
    why: List[str] = []

    def add(key: str, points: int, text: str) -> None:
        if points:
            pts[key] = points
            why.append(f"+{points} {text}")

    # 1. lower-timeframe structure agrees (30m, 15m)
    add("ltf_structure", int(_bias_ok(ctx["m30_bias"], direction)) + int(_bias_ok(ctx["m15_bias"], direction)),
        "30m/15m structure agrees with HTF bias")

    # 2. POI quality (Meraj: +3 ONLY for 4H Order Block / 4H FVG+OB; +2 for 1H OB/FVG or 4H S/R)
    notes_txt = " ".join(ctx.get("grade_notes", []))
    if ctx["grade"] == "A_PLUS" and "4H" in notes_txt:
        grade_pts = 3
    elif ctx["grade"] in ("A_PLUS", "A"):
        grade_pts = 2
    else:
        grade_pts = 0
    add("poi_quality", grade_pts, f"POI grade {str(ctx['grade']).replace('_', '+')}")

    # 3. OB + FVG overlap
    if any("overlapping FVG" in n or "FVG overlapping" in n for n in ctx.get("grade_notes", [])):
        add("ob_fvg_overlap", 1, "FVG overlaps the order block")

    # 4. premium / discount of the higher-timeframe dealing range
    top, bottom = ctx["htf_range_top"], ctx["htf_range_bottom"]
    if top > bottom:
        eq = (top + bottom) / 2.0
        if (direction == "SELL" and entry >= eq) or (direction == "BUY" and entry <= eq):
            add("premium_discount", 1, "sell from premium / buy from discount")

    # 5-6. daily + weekly structure
    if _bias_ok(ctx["daily_bias"], direction):
        add("daily_bias", 1, "daily bias agrees")
    if _bias_ok(ctx["weekly_bias"], direction):
        add("weekly_bias", 1, "weekly bias agrees")

    # 7. sweep of a real liquidity pool: previous day / week extreme or the 12-bar swing on 15m
    swept = False
    if direction == "SELL":
        pools = [ctx["pdh"], ctx["pwh"], ctx["swing_high_15m"]]
        swept = any(p > 0 and ctx["sweep_extreme"] >= p - 0.3 for p in pools)
    else:
        pools = [ctx["pdl"], ctx["pwl"], ctx["swing_low_15m"]]
        swept = any(p > 0 and ctx["sweep_extreme"] <= p + 0.3 for p in pools)
    if swept:
        add("liquidity_pool_sweep", 1, "sweep took a real liquidity pool (PDH/PDL/PWH/PWL/swing)")

    # 8. rejection candle
    if ctx.get("rejection_wick"):
        add("rejection_candle", 1, "confirmation candle shows a rejection wick")

    # 8b. 3rd Equal Highs -> Dump / 3rd Equal Lows -> Pump (Meiraj triple-tap liquidity rule)
    if ctx.get("triple_equal_tap"):
        add("triple_equal_tap", 2, "3rd Equal Highs/Lows sweep & rejection (dump/pump trigger)")

    # 9. kill zone
    if ctx.get("in_kill_zone"):
        add("kill_zone", 1, "inside a kill zone")

    # 10. calm entry (last closed 5m range <= 2.5x its recent average)
    if ctx.get("calm", True):
        add("calm_entry", 1, "not chasing a volatility spike")

    # 11. reward:risk >= 2
    if ctx.get("rr", 0.0) >= 2.0:
        add("rr_2", 1, "reward:risk >= 1:2")

    return sum(pts.values()), why, pts
