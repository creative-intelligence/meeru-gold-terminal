"""Meraj's range trading, implemented as literally as the notes allow (see memory: meraj-range-trading-rules, L15).

Meraj's definition
  * Range top = a level above which NO candle has CLOSED; bottom = a level below which no candle has closed (wicks ignored).
  * The same top/bottom must hold on 5m, 15m, 30m and 1H closes ("the absolutely perfect range"). A bigger range is safer.
  * Trade range-to-range only (edge to edge), never from the middle, never on pullbacks, always WITH the 4H/1H bias.
  * Entry = confirmation: after the liquidity sweep a 5m candle closes back in trade direction (or closes outside the range
    and a second 5m candle confirms with the sweep). TP is defined first (opposite edge / next 1H-4H level), SL beyond the
    range (about one range height), reward:risk about 1:2 to 1:3.  First trade = scalp of 50-100 pips.
  * If one side breaks (a candle closes outside) that range is invalid until it is reclaimed.
All size limits are expressed in ATR units so the logic is the same in any volatility regime (2024 vs 2026).
"""
from __future__ import annotations
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

from .config import settings

Candle = Dict[str, float]


@dataclass
class Rng:
    top: float
    bottom: float
    bars: int
    touches_top: int
    touches_bottom: int
    start_ms: int

    @property
    def height(self) -> float:
        return self.top - self.bottom


def atr(candles: List[Candle], n: int = 14) -> float:
    w = candles[-n:]
    return sum(c["high"] - c["low"] for c in w) / len(w) if w else 0.0


def _touches(w: List[Candle], level: float, tol: float, side: str) -> int:
    """Number of separate visits to an edge (visits at least 3 bars apart)."""
    count, last_i = 0, -10
    for i, c in enumerate(w):
        hit = c["high"] >= level - tol if side == "top" else c["low"] <= level + tol
        if hit and i - last_i >= 3:
            count += 1
            last_i = i
    return count


def _closes_inside(candles: List[Candle], start_ms: int, bottom: float, top: float, tol: float) -> bool:
    seg = [c for c in candles if c["time_ms"] >= start_ms]
    return all(bottom - tol <= c["close"] <= top + tol for c in seg)


def build_range(w15: List[Candle], c30: List[Candle], c1h: List[Candle], atr_v: float,
                min_h: float = 2.0, max_h: float = 14.0) -> Optional[Rng]:
    """w15 = closed 15m candles forming the window. Valid only if Meraj's tests pass."""
    if len(w15) < 12 or atr_v <= 0:
        return None
    top = max(max(c["open"], c["close"]) for c in w15)
    bottom = min(min(c["open"], c["close"]) for c in w15)
    h = top - bottom
    if not (min_h * atr_v <= h <= max_h * atr_v):
        return None
    tol = 0.18 * h
    tt, tb = _touches(w15, top, tol, "top"), _touches(w15, bottom, tol, "bottom")
    if tt < 2 or tb < 2:                                   # an edge must have been respected at least twice
        return None
    start = int(w15[0]["time_ms"])
    ctol = (0.25 if settings.RANGE_WIDE else 0.12) * h          # Meraj draws it "a little wider" so 30m/1H agree
    if not _closes_inside(c30, start, bottom, top, ctol):       # same range on 30m closes
        return None
    if not _closes_inside(c1h, start, bottom, top, ctol):       # ...and on 1H closes
        return None
    return Rng(top, bottom, len(w15), tt, tb, start)


def find_current_range(closed15: List[Candle], c30: List[Candle], c1h: List[Candle], atr_v: float) -> Optional[Rng]:
    """Biggest valid range ending at the last closed 15m candle (bigger = safer, per Meraj)."""
    for L in (64, 48, 40, 32, 24, 16):
        if len(closed15) >= L:
            r = build_range(closed15[-L:], c30, c1h, atr_v)
            if r:
                return r
    return None


def find_broken_range(closed15: List[Candle], c30: List[Candle], c1h: List[Candle], atr_v: float,
                      max_age: int = 8) -> Optional[Tuple[Rng, str, int]]:
    """A valid range that a closed 15m candle recently broke out of and that has NOT been reclaimed since.
    Returns (range, 'DOWN'|'UP', bars_since_break)."""
    for m in range(1, max_age + 1):
        base = closed15[:-m]
        brk = closed15[-m]
        after = closed15[-m + 1:] if m > 1 else []
        for L in (64, 48, 40, 32, 24, 16):
            if len(base) < L:
                continue
            r = build_range(base[-L:], c30, c1h, atr_v)
            if not r:
                continue
            # Meraj: a breakdown is invalid once a candle CLOSES back inside the range (reclaim). No tolerance.
            if brk["close"] < r.bottom - 0.02 * r.height and all(c["close"] <= r.top for c in after):
                if all(c["close"] < r.bottom for c in after):
                    return r, "DOWN", m
            if brk["close"] > r.top + 0.02 * r.height and all(c["close"] >= r.bottom for c in after):
                if all(c["close"] > r.top for c in after):
                    return r, "UP", m
    return None


def next_structure(direction: str, entry: float, levels: List[float], min_dist: float, fallback: float) -> float:
    """Next 1H/4H level in trade direction at least min_dist away (TP is defined first, on higher timeframes)."""
    if direction == "SELL":
        c = sorted([p for p in levels if p <= entry - min_dist], reverse=True)
        return round(c[0], 2) if c else round(fallback, 2)
    c = sorted([p for p in levels if p >= entry + min_dist])
    return round(c[0], 2) if c else round(fallback, 2)


def evaluate(direction: str, closed15: List[Candle], c30: List[Candle], c1h: List[Candle], candles5: List[Candle],
             levels: List[float], live_px: float, poi_levels: Optional[List[float]] = None) -> Dict[str, Any]:
    """Returns {'cand': None|dict, 'why': text, 'range': Rng|None}. 'cand' holds mode, sl, tp1, tp2, tag, sweep."""
    out: Dict[str, Any] = {"cand": None, "why": "", "range": None}
    a = atr(closed15)
    if a <= 0 or len(candles5) < 6:
        out["why"] = "Not enough data for a range"
        return out
    c5 = candles5[-2]                                    # last CLOSED 5m candle (confirmation)
    recent = candles5[-4:-1]
    r_hi, r_lo = max(c["high"] for c in recent), min(c["low"] for c in recent)
    sell = direction == "SELL"

    # ---- (1) edge fade, range-to-range, with the sweep + closed rejection candle -------------------------------------
    def edge_fade(rng: Rng, label: str) -> Optional[Dict[str, Any]]:
        h, top, bot = rng.height, rng.top, rng.bottom
        band = 0.06 if settings.EDGE_TIGHT else 0.28          # Meraj: the edge is the range boundary itself, not a 28% zone
        near_edge = (live_px >= top - band * h) if sell else (live_px <= bot + band * h)
        swept = (r_hi >= top - 0.06 * h) if sell else (r_lo <= bot + 0.06 * h)   # sweep of the boundary
        back_inside = (c5["close"] < c5["open"] and c5["close"] <= top - 0.02 * h) if sell else (c5["close"] > c5["open"] and c5["close"] >= bot + 0.02 * h)
        if not (near_edge and swept and back_inside):
            return None
        if settings.CONFIRM_15M and closed15:
            c15 = closed15[-1]
            if sell and not (c15["close"] < c15["open"]):
                return None
            if (not sell) and not (c15["close"] > c15["open"]):
                return None
        if settings.LOW_BREAK_15M:                               # Meraj: last 15m low (sell) / high (buy) must break before entry
            prev = closed15[-4:-1]
            if sell and not (closed15[-1]["low"] < min(c["low"] for c in prev)):
                return None
            if (not sell) and not (closed15[-1]["high"] > max(c["high"] for c in prev)):
                return None
        if settings.RANGE_POI:                                   # edge must coincide with a 1H/4H POI / OB / HTF level
            edge = top if sell else bot
            plv = poi_levels if poi_levels is not None else levels          # HTF POI only (never the LTF range's own edges)
            if not any(abs(L - edge) <= max(0.6 * a, 0.12 * h) for L in plv):
                return None
        entry = live_px
        win = closed15[-64:]
        w_hi = max(c["high"] for c in win) if settings.WICK_SL else 0.0    # Meraj: SL above the range's highest wick
        w_lo = min(c["low"] for c in win) if settings.WICK_SL else 0.0
        if sell:
            sl = max(r_hi, top, w_hi) + max(0.25 * h, 0.5 * a)
            tp2 = max(bot + 0.05 * h, next_structure("SELL", entry, levels, 0.5 * h, bot))
            tp2 = min(tp2, bot + 0.1 * h)
        else:
            sl = min(r_lo, bot, w_lo if settings.WICK_SL else bot) - max(0.25 * h, 0.5 * a)
            tp2 = min(top - 0.05 * h, next_structure("BUY", entry, levels, 0.5 * h, top))
            tp2 = max(tp2, top - 0.1 * h)
        return {"mode": "RANGE_EDGE_SWEEP", "mode_tag": ("MERAJ_RANGE_TOP_SHORT" if sell else "MERAJ_RANGE_BOTTOM_LONG") + label,
                "tag": f"{label.strip('_').title() or 'Range'} {bot:.2f}-{top:.2f} ({h*10:.0f} pips) {'top' if sell else 'bottom'}",
                "sweep": f"{'BSL' if sell else 'SSL'} swept {r_hi if sell else r_lo:.2f}, 5m closed back inside",
                "sl": round(sl, 2), "tp2": round(tp2, 2), "range": (bot, top)}

    rng = find_current_range(closed15, c30, c1h, a)
    out["range"] = rng
    if rng:
        h, top, bot = rng.height, rng.top, rng.bottom
        c = edge_fade(rng, "")
        if c:
            out["cand"] = c
            return out
        out["why"] = (f"Range {bot:.2f}-{top:.2f} ({h*10:.0f} pips, validated on 15m/30m/1H). Waiting at the "
                      f"{'top' if sell else 'bottom'} edge for a liquidity sweep and a closed 5m rejection (no mid-range trades).")
    if settings.RANGE_INTERNAL:                                  # Meraj: if no common range, mark a small internal 5m range
        closed5 = candles5[:-1]                                  # closed 5m candles only
        a5 = atr(closed5)
        for L in (96, 64, 48, 32):
            if len(closed5) >= L and a5 > 0:
                w5 = closed5[-L:]
                c15w = [c for c in closed15 if c["time_ms"] >= w5[0]["time_ms"]]     # same window on 15m closes
                ir = build_range(w5, c15w, [], a5, min_h=1.0, max_h=5.0)                # 5m + 15m agree (no close beyond on 15m)
                if not ir:
                    ir = build_range(w5, [], [], a5, min_h=1.0, max_h=5.0)              # 5m alone
                if ir:
                    c = edge_fade(ir, "_INTERNAL")
                    if c:
                        out["cand"] = c
                        return out
                    break

    # ---- (2) range broke on a 15m close, retest + sweep + closed 5m candle in break direction -------------------------
    bk = find_broken_range(closed15, c30, c1h, a)
    if bk:
        rb, side, m = bk
        h, top, bot = rb.height, rb.top, rb.bottom
        if sell and side == "DOWN":
            retest = (r_hi >= bot - 0.05 * h) and (r_hi <= bot + 0.35 * h)
            c15_ok = (not settings.CONFIRM_15M) or (bool(closed15) and closed15[-1]["close"] < closed15[-1]["open"])
            if retest and c5["close"] < c5["open"] and c5["close"] <= bot and c15_ok:
                entry = live_px
                sl = top + 0.1 * h                          # Meraj: stop above the range high
                tp2 = next_structure("SELL", entry, levels, 1.0 * h, bot - 2.0 * h)
                out["cand"] = {"mode": "RANGE_BREAK_RETEST", "mode_tag": "MERAJ_BREAKDOWN_RETEST_SHORT",
                               "tag": f"Broken range bottom {bot:.2f} (broke {m} x15m ago)",
                               "sweep": f"Retest high {r_hi:.2f} rejected, 5m closed below the range", "sl": round(sl, 2), "tp2": round(tp2, 2), "range": (bot, top)}
                return out
            out["why"] = out["why"] or f"Range {bot:.2f}-{top:.2f} broke DOWN. Waiting for a retest of {bot:.2f} + closed bearish 5m (no chasing)."
        if (not sell) and side == "UP":
            retest = (r_lo <= top + 0.05 * h) and (r_lo >= top - 0.35 * h)
            c15_ok = (not settings.CONFIRM_15M) or (bool(closed15) and closed15[-1]["close"] > closed15[-1]["open"])
            if retest and c5["close"] > c5["open"] and c5["close"] >= top and c15_ok:
                entry = live_px
                sl = bot - 0.1 * h                          # Meraj: stop below the range low
                tp2 = next_structure("BUY", entry, levels, 1.0 * h, top + 2.0 * h)
                out["cand"] = {"mode": "RANGE_BREAK_RETEST", "mode_tag": "MERAJ_BREAKOUT_RETEST_LONG",
                               "tag": f"Broken range top {top:.2f} (broke {m} x15m ago)",
                               "sweep": f"Retest low {r_lo:.2f} held, 5m closed above the range", "sl": round(sl, 2), "tp2": round(tp2, 2), "range": (bot, top)}
                return out
            out["why"] = out["why"] or f"Range {bot:.2f}-{top:.2f} broke UP. Meraj: buy only on the RETEST of {top:.2f} with a closed bullish 5m."
    if not out["why"]:
        out["why"] = "No valid Meraj range right now (needs 2+ respected touches per edge and the same range on 15m/30m/1H closes). No trade."
    return out
