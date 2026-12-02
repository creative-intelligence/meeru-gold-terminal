"""Backtester: replays history through the REAL strategy engine (same code as live) and simulates the Meraj trade
management (50% at TP1, SL to entry at +50 pips, trail). Run from the backend folder:

    python -m app.backtest --days 30
    python -m app.backtest --file path/to/candles_5m.json    # [{time_ms,open,high,low,close,volume}, ...]

LIMITATIONS (be honest with your community): history comes from PAXG (a gold token) unless you supply OANDA
candles; the historical news calendar is not replayed (trades during news are NOT filtered); fills are assumed at
the signal price plus a flat 3-pip cost; inside one 5m bar a stop-loss is assumed to hit before a target (conservative).
A backtest is evidence, not a guarantee."""
from __future__ import annotations
import argparse
import json
import logging
import os
import sys
import time
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .clock import PKT_TZ, set_replay_time
from .config import settings
from .live_market import live_market  # noqa: F401  (ensures the replay hooks are loaded)
from .replay_feed import replay_feed
from . import meraj_rules as rules

logger = logging.getLogger(__name__)
FIVE_MIN = 300_000
SPREAD_PIPS = float(os.environ.get("BACKTEST_SPREAD_PIPS", "3.0"))   # typical gold spread + slippage per trade


@dataclass
class SimTrade:
    direction: str
    entry: float
    sl: float
    tp1: float
    tp2: float
    lot: float
    grade: str
    mode: str
    session: str
    entry_ts: int
    score: int = 0
    features: Dict[str, Any] = field(default_factory=dict)
    mae: float = 0.0
    mfe: float = 0.0
    bars: int = 0
    original_sl: float = 0.0
    be_locked: bool = False
    tp1_hit: bool = False
    half_booked_pips: float = 0.0
    peak_pips: float = 0.0

    def __post_init__(self) -> None:
        self.original_sl = self.sl


class _FakeNews:
    is_lockout_active = False
    folder_state = "BACKTEST_NO_NEWS"
    lockout_reason = ""
    current_time_pkt = ""


def _pips(direction: str, entry: float, px: float) -> float:
    return (entry - px) * 10 if direction == "SELL" else (px - entry) * 10


def step_trade(t: SimTrade, high: float, low: float) -> Optional[Dict[str, Any]]:
    """Advance one 5m bar. Returns the closed-trade record when the trade ends, else None. SL is checked first."""
    sell = t.direction == "SELL"
    adverse, favorable = (high, low) if sell else (low, high)
    t.bars += 1
    t.mae = max(t.mae, -_pips(t.direction, t.entry, adverse))      # worst pips against us so far
    t.mfe = max(t.mfe, _pips(t.direction, t.entry, favorable))     # best pips for us so far

    if (sell and adverse >= t.sl) or ((not sell) and adverse <= t.sl):
        return _close(t, t.sl, "BREAK_EVEN" if t.be_locked else "LOSS")

    peak = _pips(t.direction, t.entry, favorable)
    t.peak_pips = max(t.peak_pips, peak)
    if not t.be_locked and t.peak_pips >= 35.0:
        guard_sl = round(t.entry + 3.5 if sell else t.entry - 3.5, 2)
        if (sell and guard_sl < t.sl) or ((not sell) and guard_sl > t.sl):
            t.sl = guard_sl
    if not t.be_locked and peak >= settings.BREAK_EVEN_PIPS:
        t.sl, t.be_locked = t.entry, True
        # Meraj rule: at +50p BE milestone, book 50% scalp profit immediately
        if not t.tp1_hit:
            t.tp1_hit = True
            t.half_booked_pips = max(t.half_booked_pips, settings.BREAK_EVEN_PIPS)
    if ((sell and favorable <= t.tp1) or ((not sell) and favorable >= t.tp1)):
        t.tp1_hit, t.be_locked = True, True
        t.half_booked_pips = max(t.half_booked_pips, _pips(t.direction, t.entry, t.tp1))
        lock_tp1 = round(t.entry - 2.5 if sell else t.entry + 2.5, 2)
        if (sell and lock_tp1 < t.sl) or ((not sell) and lock_tp1 > t.sl):
            t.sl = lock_tp1
    if t.tp1_hit:
        steps = int(max(t.peak_pips - 50.0, 0.0) // 25)
        if steps >= 1:
            lock = 2.5 + steps * 2.5
            new_sl = t.entry - lock if sell else t.entry + lock
            if (sell and new_sl < t.sl) or ((not sell) and new_sl > t.sl):
                t.sl = round(new_sl, 2)
    if (sell and favorable <= t.tp2) or ((not sell) and favorable >= t.tp2):
        return _close(t, t.tp2, "WIN")
    return None


def _close(t: SimTrade, exit_px: float, outcome: str) -> Dict[str, Any]:
    runner = _pips(t.direction, t.entry, exit_px)
    tp1_pips = t.half_booked_pips if t.half_booked_pips > 0 else _pips(t.direction, t.entry, t.tp1)
    pips = round(0.5 * tp1_pips + 0.5 * runner, 1) if t.tp1_hit else round(runner, 1)
    pips = round(pips - SPREAD_PIPS, 1)        # trading cost: every trade pays the spread once
    if t.tp1_hit and outcome == "BREAK_EVEN" and pips > 0:
        outcome = "WIN"
    return {"direction": t.direction, "entry_price": t.entry, "exit_price": exit_px, "sl_price": t.original_sl,
            "tp1": t.tp1, "tp2": t.tp2, "lot_size": t.lot, "grade": t.grade, "mode": t.mode, "session": t.session, "score": t.score, "mae_pips": round(t.mae, 1), "mfe_pips": round(t.mfe, 1), "bars_held": t.bars,
            "sl_pips": round(abs(t.entry - t.original_sl) * 10, 1), "tp1_pips": round(abs(t.tp1 - t.entry) * 10, 1), **t.features,
            "outcome": outcome, "final_pips": pips, "pnl_usd": round(pips * 0.10 * (t.lot / 0.01), 2), "tp1_hit": t.tp1_hit}


def compute_stats(trades: List[Dict[str, Any]]) -> Dict[str, Any]:
    n = len(trades)
    if n == 0:
        return {"trades": 0, "note": "No trades - the rules are strict; try more days."}
    wins = [t for t in trades if t["outcome"] == "WIN"]
    losses = [t for t in trades if t["outcome"] == "LOSS"]
    bes = [t for t in trades if t["outcome"] == "BREAK_EVEN"]
    gross_win = sum(t["final_pips"] for t in trades if t["final_pips"] > 0)
    gross_loss = -sum(t["final_pips"] for t in trades if t["final_pips"] < 0)
    equity, peak, max_dd, streak, worst = 0.0, 0.0, 0.0, 0, 0
    for t in trades:
        equity += t["final_pips"]
        peak = max(peak, equity)
        max_dd = max(max_dd, peak - equity)
        streak = streak + 1 if t["outcome"] == "LOSS" else 0
        worst = max(worst, streak)

    def bucket(key: str) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for t in trades:
            b = out.setdefault(str(t.get(key)), {"trades": 0, "wins": 0, "pips": 0.0})
            b["trades"] += 1
            b["wins"] += 1 if t["outcome"] == "WIN" else 0
            b["pips"] = round(b["pips"] + t["final_pips"], 1)
        return out

    return {
        "trades": n, "wins": len(wins), "losses": len(losses), "break_even": len(bes),
        "win_rate_pct": round(100.0 * len(wins) / n, 1),
        "loss_rate_pct": round(100.0 * len(losses) / n, 1),
        "total_pips": round(equity, 1),
        "total_usd_at_0_01_lot": round(sum(t["pnl_usd"] for t in trades), 2),
        "avg_win_pips": round(sum(t["final_pips"] for t in wins) / len(wins), 1) if wins else 0.0,
        "avg_loss_pips": round(sum(t["final_pips"] for t in losses) / len(losses), 1) if losses else 0.0,
        "expectancy_pips_per_trade": round(equity / n, 1),
        "profit_factor": round(gross_win / gross_loss, 2) if gross_loss > 0 else None,
        "max_drawdown_pips": round(max_dd, 1),
        "longest_losing_streak": worst,
        "by_grade": bucket("grade"), "by_mode": bucket("mode"), "by_session": bucket("session"), "by_score": bucket("score"),
    }


def fetch_binance_5m(days: int, start_ms: Optional[int] = None, end_ms: Optional[int] = None) -> List[Dict[str, float]]:
    end = end_ms if end_ms is not None else int(time.time() * 1000)
    start = start_ms if start_ms is not None else end - days * 86_400_000
    out: List[Dict[str, float]] = []
    while start < end:
        url = f"https://api.binance.com/api/v3/klines?symbol=PAXGUSDT&interval=5m&limit=1000&startTime={start}"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=20) as r:
            raw = json.loads(r.read().decode("utf-8"))
        if not raw:
            break
        for k in raw:
            out.append({"time_ms": int(k[0]), "open": float(k[1]), "high": float(k[2]), "low": float(k[3]), "close": float(k[4]), "volume": float(k[5])})
        start = int(raw[-1][0]) + FIVE_MIN
        if len(raw) < 1000:
            break
    return [c for c in out if c["time_ms"] < end]


def run_backtest(candles_5m: List[Dict[str, float]], warmup_bars: int = 1800, step: int = 1, progress: bool = False,
                 max_trades: Optional[int] = None) -> Dict[str, Any]:
    """Walk forward bar by bar. The engine only ever sees data up to the current bar."""
    from .strategy_engine import strategy_engine   # late import: keeps pure-stat helpers importable without the engine

    replay_feed.load(candles_5m)
    replay_feed.start()
    history: List[Dict[str, Any]] = []
    open_trade: Optional[SimTrade] = None
    pending_post: List[Dict[str, Any]] = []
    started = time.time()
    try:
        for i in range(warmup_bars, len(candles_5m) - 1):
            bar = candles_5m[i - 1]                         # last CLOSED bar at step time
            ts = bar["time_ms"] + FIVE_MIN
            set_replay_time(ts)
            replay_feed.set_time(ts)

            for pt in pending_post:                         # diagnostics only: what happened AFTER a stop-out
                if pt["left"] > 0 and not pt["hit"]:
                    fav = candles_5m[i]["low"] if pt["sell"] else candles_5m[i]["high"]
                    pt["hit"] = (fav <= pt["tp1"]) if pt["sell"] else (fav >= pt["tp1"])
                    pt["left"] -= 1
                    pt["rec"]["tp1_reached_after_stop"] = bool(pt["hit"])

            if open_trade is not None:
                nxt = candles_5m[i]                         # the trade is managed on the bars that follow entry
                rec = step_trade(open_trade, nxt["high"], nxt["low"])
                if rec:
                    rec["exit_time"] = datetime.fromtimestamp((nxt["time_ms"] + FIVE_MIN) / 1000, tz=PKT_TZ).strftime("%Y-%m-%d %H:%M PKT")
                    rec["entry_time"] = datetime.fromtimestamp(open_trade.entry_ts / 1000, tz=PKT_TZ).strftime("%Y-%m-%d %H:%M PKT")
                    history.append(rec)
                    if rec["outcome"] == "LOSS":
                        rec["tp1_reached_after_stop"] = False
                        pending_post.append({"rec": rec, "sell": open_trade.direction == "SELL", "tp1": open_trade.tp1, "left": 72, "hit": False})
                        pending_post[:] = [p for p in pending_post if p["left"] > 0 and not p["hit"]]
                    open_trade = None
                    if max_trades and len(history) >= max_trades:
                        break
                continue

            if (i - warmup_bars) % step or not rules.market_open(datetime.fromtimestamp(ts / 1000, tz=timezone.utc)):
                continue
            try:
                res = strategy_engine._evaluate_sync(None, _FakeNews(), history=history, has_active_trade=False)
            except Exception as e:      # a single bad step must never stop the run
                logger.debug(f"step error {e}")
                continue
            s = res["setup"]
            if s["has_trade"]:
                open_trade = SimTrade(s["direction"], s["entry"], s["stop_loss"], s["tp1"], s["tp2"], s["recommended_lot"],
                                      str(s.get("grade")), s["trade_mode"], s["session"]["name"], ts, int(s.get("score") or 0),
                                      features={"atr15": s.get("atr15"), "rr": s.get("rr"), "hour_pkt": datetime.fromtimestamp(ts / 1000, tz=PKT_TZ).hour,
                                                "pts": s.get("score_points", {})})
            if progress and (i - warmup_bars) % 500 == 0:
                done = 100.0 * (i - warmup_bars) / max(len(candles_5m) - warmup_bars, 1)
                print(f"  {done:5.1f}%  trades={len(history)}  ({int(time.time() - started)}s)", file=sys.stderr)
    finally:
        replay_feed.stop()
        set_replay_time(None)
    return {"stats": compute_stats(history), "trades": history,
            "period": {"from": datetime.fromtimestamp(candles_5m[warmup_bars]["time_ms"] / 1000, tz=PKT_TZ).strftime("%Y-%m-%d"),
                       "to": datetime.fromtimestamp(candles_5m[-1]["time_ms"] / 1000, tz=PKT_TZ).strftime("%Y-%m-%d")},
            "disclaimer": "Backtest on PAXG proxy data, no historical news filter; a 3-pip spread/slippage cost is charged per trade. Not a guarantee of future results."}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--file", help="JSON file with 5m candles instead of downloading")
    ap.add_argument("--step", type=int, default=1, help="evaluate every N bars (1 = every 5 minutes)")
    ap.add_argument("--out", default=None)
    ap.add_argument("--start", help="YYYY-MM-DD (UTC) start of the window to download")
    ap.add_argument("--end", help="YYYY-MM-DD (UTC) end of the window")
    ap.add_argument("--max-trades", type=int, default=None, help="stop as soon as N trades have closed")
    ap.add_argument("--csv", default=None, help="also write the trade list as CSV (for cross-checking on FX Replay)")
    a = ap.parse_args()
    data_dir = os.environ.get("DATA_DIR") or os.path.dirname(__file__)
    os.makedirs(os.path.join(data_dir, "backtests"), exist_ok=True)
    cache = os.path.join(data_dir, "backtests", f"paxg_5m_{a.days}d.json")
    if a.start:
        d0 = datetime.strptime(a.start, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        d1 = datetime.strptime(a.end, "%Y-%m-%d").replace(tzinfo=timezone.utc) if a.end else datetime.now(timezone.utc)
        cache = os.path.join(data_dir, "backtests", f"paxg_5m_{a.start}_{d1.strftime('%Y-%m-%d')}.json")
        if os.path.exists(cache):
            candles = json.load(open(cache, encoding="utf-8"))
        else:
            print(f"Downloading {a.start} -> {d1.date()} ...", file=sys.stderr)
            candles = fetch_binance_5m(0, int(d0.timestamp() * 1000), int(d1.timestamp() * 1000))
            json.dump(candles, open(cache, "w", encoding="utf-8"))
    elif a.file:
        candles = json.load(open(a.file, encoding="utf-8"))
    elif os.path.exists(cache):
        candles = json.load(open(cache, encoding="utf-8"))
    else:
        print(f"Downloading {a.days} days of 5m candles...", file=sys.stderr)
        candles = fetch_binance_5m(a.days)
        json.dump(candles, open(cache, "w", encoding="utf-8"))
    print(f"{len(candles)} candles", file=sys.stderr)
    result = run_backtest(candles, step=a.step, progress=True, max_trades=a.max_trades)
    out = a.out or os.path.join(data_dir, "backtests", f"result_{datetime.now().strftime('%Y%m%d_%H%M')}.json")
    json.dump(result, open(out, "w", encoding="utf-8"), indent=2)
    if a.csv:
        import csv
        cols = ["entry_time", "exit_time", "direction", "grade", "mode", "session", "entry_price", "sl_price", "tp1", "tp2", "exit_price", "lot_size", "outcome", "final_pips", "pnl_usd"]
        with open(a.csv, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
            w.writeheader()
            w.writerows(result["trades"])
    print(json.dumps(result["stats"], indent=2))
    print(f"saved: {out}", file=sys.stderr)


if __name__ == "__main__":
    main()
