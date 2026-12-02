from typing import Dict, Any, List, Optional
from pydantic import BaseModel
import os
import json
import logging
from datetime import datetime, timezone, timedelta

from .confirmation_engine import confirmation_engine, CandleData
from .config import settings

logger = logging.getLogger(__name__)

# Data dir is configurable (set DATA_DIR to a persistent volume in the cloud). Never write outside the project.
DATA_DIR = os.environ.get("DATA_DIR") or os.path.dirname(__file__)
JOURNAL_FILE = os.path.join(DATA_DIR, "trades_journal_50.json")
MD_JOURNAL_FILE = os.path.join(DATA_DIR, "Meiraj_50_Trades_Institutional_Journal.md")
PKT_TZ = timezone(timedelta(hours=5))


class ActiveTrade(BaseModel):
    trade_id: str
    trade_number: int  # 1 to 50
    symbol: str = "OANDA:XAUUSD"
    direction: str = "SELL"  # "SELL" or "BUY"
    setup_name: str
    entry_price: float
    current_price: float
    sl_price: float
    original_sl: float
    be_trigger_price: float
    is_be_locked: bool
    tp1_price: float
    is_tp1_hit: bool
    half_booked_pips: float = 0.0
    tp2_price: float
    lot_size: float = 0.01
    floating_pips: float
    floating_pnl_usd: float
    peak_pips_profit: float
    status: str  # "RUNNING_ACTIVE", "RUNNING_RISK_FREE", "CLOSED_WIN", "CLOSED_BE", "CLOSED_SL"
    confluences: List[str]
    entry_time: str


class TradeManager:
    """
    Meiraj Active Trade & 50-Trade Milestone Tracker.
    Strictly Enforces:
    1. Zero 5M candle gambling (Edge-to-Edge + Sweep + Closed 5m Confirmation + Cooldown).
    2. The +50 Pip Mandatory Iron Break-Even Lock.
    3. TP1 50% partial cash profit banking.
    4. TP2 runner trail to Point B / Range Bottom.
    5. Persistent 50-Trade Journal stored in JSON (both active & completed).
    """

    def __init__(self):
        self.active_trades: List[ActiveTrade] = []
        self.trade_history: List[Dict[str, Any]] = []
        self.last_trade_candle_ts: int = 0
        self.last_scan_status: str = "SCANNING_LIVE_MARKET"
        self.load_journal()

    def load_journal(self):
        if os.path.exists(JOURNAL_FILE):
            try:
                with open(JOURNAL_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self.trade_history = data.get("completed_trades", [])
                    self.last_trade_candle_ts = data.get("last_trade_candle_ts", 0)
                    active_raw = data.get("active_trade")
                    if active_raw:
                        self.active_trades = [ActiveTrade(**active_raw)]
            except Exception as e:
                logger.error(f"Failed to load trades journal: {e}")

    def save_journal(self):
        try:
            data = {
                "total_target": 50,
                "completed_count": len(self.trade_history),
                "last_trade_candle_ts": self.last_trade_candle_ts,
                "last_scan_status": self.last_scan_status,
                "active_trade": self.active_trades[0].dict() if self.active_trades else None,
                "completed_trades": self.trade_history,
                "last_updated": datetime.now(PKT_TZ).strftime("%Y-%m-%d %H:%M:%S PKT")
            }
            tmp = JOURNAL_FILE + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
            os.replace(tmp, JOURNAL_FILE)   # atomic: a crash can never leave a half-written journal
            self.export_markdown_journal()
        except Exception as e:
            logger.error(f"Failed to save trades journal: {e}")

    def export_markdown_journal(self):
        try:
            completed = len(self.trade_history)
            wins = sum(1 for t in self.trade_history if t.get("outcome") == "WIN")
            bes = sum(1 for t in self.trade_history if t.get("outcome") == "BREAK_EVEN")
            losses = sum(1 for t in self.trade_history if t.get("outcome") == "LOSS")
            total_pips = round(sum(t.get("final_pips", 0) for t in self.trade_history), 1)
            net_pnl = round(sum(t.get("pnl_usd", 0) for t in self.trade_history), 2)
            win_rate = f"{round((wins / completed) * 100, 1)}%" if completed > 0 else "—"

            lines = [
                "# 🏆 Meiraj SMC 50-Trade Autonomous Journal (Live OANDA:XAUUSD)",
                f"**Last Updated:** {datetime.now(PKT_TZ).strftime('%Y-%m-%d %H:%M:%S PKT')}  ",
                "**Rules:** Strict Meiraj SMC • 4H Bias Locked • Edge-to-Edge Only (No Mid-Range / No 5M Gambling) • +50p Mandatory BE Lock • TP1 50% Partial  ",
                "",
                "## 📊 Overall Progress (0 to 50)",
                "",
                "| Target | Completed | Active Trade | Wins | Break-Even | Losses | Win Rate | Total Pips | Net PnL (0.01 Lot) |",
                "| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
                f"| **50** | **{completed} / 50** | **{'#' + str(self.active_trades[0].trade_number) if self.active_trades else 'Waiting'}** | {wins} | {bes} | {losses} | {win_rate} | {total_pips}p | ${net_pnl:.2f} |",
                "",
            ]

            if self.active_trades:
                at = self.active_trades[0]
                lines.extend([
                    f"## 🟡 Currently Running: Trade #{at.trade_number} ({at.direction} @ {at.entry_price:.2f})",
                    f"- **Status:** `{at.status}` | **Live Price:** `{at.current_price:.2f}` | **Floating:** `{at.floating_pips:+.1f} pips` (`${at.floating_pnl_usd:+.2f}`)",
                    f"- **Original SL:** `{at.original_sl:.2f}` | **Current SL:** `{at.sl_price:.2f}` ({'🔒 BE LOCKED' if at.is_be_locked else 'Watching +50p BE @ ' + str(at.be_trigger_price)})",
                    f"- **TP1 (50% Bank):** `{at.tp1_price:.2f}` ({'✅ HIT' if at.is_tp1_hit else 'Pending'}) | **TP2 (Final Target):** `{at.tp2_price:.2f}`",
                    f"- **Opened:** `{at.entry_time}`",
                    "",
                ])
            else:
                lines.extend([
                    f"## ⏳ Scanner Status: `{self.last_scan_status}`",
                    "",
                ])

            lines.extend([
                "## 📜 Completed Trades Log",
                "",
                "| # | Direction | Setup | Entry | Exit | SL | TP1 | TP2 | Outcome | Pips | PnL ($) | Time |",
                "| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |",
            ])

            if not self.trade_history:
                lines.append("| — | — | *Waiting for first trade completion* | — | — | — | — | — | — | — | — | — |")
            else:
                for t in self.trade_history:
                    lines.append(
                        f"| **#{t['trade_number']}** | {t['direction']} | {t['setup_name']} | {t['entry_price']:.2f} | {t['exit_price']:.2f} | {t['sl_price']:.2f} | {t['tp1']:.2f} | {t['tp2']:.2f} | **{t['outcome']}** | {t['final_pips']:+.1f}p | ${t['pnl_usd']:+.2f} | {t['entry_time']} ➔ {t['exit_time']} |"
                    )

            with open(MD_JOURNAL_FILE, "w", encoding="utf-8") as f:
                f.write("\n".join(lines) + "\n")
        except Exception as e:
            logger.error(f"Failed to export markdown journal: {e}")

    def update_price(self, trade: ActiveTrade, current_price: float) -> ActiveTrade:
        trade.current_price = round(current_price, 2)

        if trade.direction == "SELL":
            pips = (trade.entry_price - current_price) * 10
        else:
            pips = (current_price - trade.entry_price) * 10

        trade.floating_pips = round(pips, 1)
        pip_dollar_value = 0.10 * (trade.lot_size / 0.01)
        trade.floating_pnl_usd = round(pips * pip_dollar_value, 2)

        if trade.floating_pips > trade.peak_pips_profit:
            trade.peak_pips_profit = trade.floating_pips

        # Active Risk-Cut at +35p: tighten SL to -50p (prevents -120p losses without clipping normal -35p pullbacks)
        if not trade.is_be_locked and trade.peak_pips_profit >= 35.0:
            guard_sl = round(trade.entry_price + 5.0 if trade.direction == "SELL" else trade.entry_price - 5.0, 2)
            better = guard_sl < trade.sl_price if trade.direction == "SELL" else guard_sl > trade.sl_price
            if better:
                trade.sl_price = guard_sl

        # Meraj: at +50 pips move SL to entry AND book 50% scalp profit
        if not trade.is_be_locked and trade.floating_pips >= settings.BREAK_EVEN_PIPS:
            trade.sl_price = trade.entry_price
            trade.is_be_locked = True
            trade.status = "RUNNING_RISK_FREE"
            if not trade.is_tp1_hit:
                trade.is_tp1_hit = True
                trade.half_booked_pips = max(trade.half_booked_pips, settings.BREAK_EVEN_PIPS)

        # Check TP1 Hit (50% Partial Bank + lock +25 pips)
        if (trade.direction == "SELL" and current_price <= trade.tp1_price) or \
           (trade.direction == "BUY" and current_price >= trade.tp1_price):
            trade.is_tp1_hit = True
            trade.is_be_locked = True
            tp1_dist = abs(trade.entry_price - trade.tp1_price) * 10
            trade.half_booked_pips = max(trade.half_booked_pips, tp1_dist)
            lock_tp1 = round(trade.entry_price - 2.5 if trade.direction == "SELL" else trade.entry_price + 2.5, 2)
            better = lock_tp1 < trade.sl_price if trade.direction == "SELL" else lock_tp1 > trade.sl_price
            if better:
                trade.sl_price = lock_tp1

        # Active Risk Trail: after TP1, lock +25 pips for every extra +25p of move; SL only ever improves
        if trade.is_tp1_hit:
            steps = int(max(trade.peak_pips_profit - 50.0, 0.0) // 25)
            if steps >= 1:
                lock = 2.5 + steps * 2.5
                new_sl = round(trade.entry_price - lock if trade.direction == "SELL" else trade.entry_price + lock, 2)
                better = new_sl < trade.sl_price if trade.direction == "SELL" else new_sl > trade.sl_price
                if better:
                    trade.sl_price = new_sl

        # Check TP2 Hit (Final Target)
        if (trade.direction == "SELL" and current_price <= trade.tp2_price) or \
           (trade.direction == "BUY" and current_price >= trade.tp2_price):
            trade.status = "CLOSED_WIN"
            self.archive_closed_trade(trade, outcome="WIN", exit_price=trade.tp2_price)
            return trade

        # Check SL Hit
        if (trade.direction == "SELL" and current_price >= trade.sl_price) or \
           (trade.direction == "BUY" and current_price <= trade.sl_price):
            if trade.is_be_locked:
                trade.status = "CLOSED_BE"
                self.archive_closed_trade(trade, outcome="BREAK_EVEN", exit_price=trade.sl_price)
            else:
                trade.status = "CLOSED_SL"
                self.archive_closed_trade(trade, outcome="LOSS", exit_price=trade.sl_price)
            return trade

        self.save_journal()
        return trade

    def reduce_risk_for_news(self, trade: ActiveTrade) -> bool:
        """Meraj: if already in a trade when red/orange news approaches, de-risk - SL to entry if in profit."""
        if trade.is_be_locked or trade.floating_pips <= 0:
            return False
        trade.sl_price = trade.entry_price
        trade.is_be_locked = True
        trade.status = "RUNNING_RISK_FREE"
        self.save_journal()
        return True

    def archive_closed_trade(self, trade: ActiveTrade, outcome: str, exit_price: float):
        if trade.direction == "SELL":
            runner_pips = (trade.entry_price - exit_price) * 10
            tp1_pips = (trade.entry_price - trade.tp1_price) * 10
        else:
            runner_pips = (exit_price - trade.entry_price) * 10
            tp1_pips = (trade.tp1_price - trade.entry_price) * 10
        if trade.is_tp1_hit:
            booked = trade.half_booked_pips if trade.half_booked_pips > 0 else tp1_pips
            exact_pips = round((0.5 * booked) + (0.5 * runner_pips), 1)
            if outcome == "BREAK_EVEN" and exact_pips > 0:
                outcome = "WIN"
        else:
            exact_pips = round(runner_pips, 1)
        pip_dollar_value = 0.10 * (trade.lot_size / 0.01)
        exact_pnl = round(exact_pips * pip_dollar_value, 2)

        record = {
            "trade_number": trade.trade_number,
            "trade_id": trade.trade_id,
            "symbol": trade.symbol,
            "direction": trade.direction,
            "setup_name": trade.setup_name,
            "entry_price": trade.entry_price,
            "exit_price": exit_price,
            "sl_price": trade.original_sl,
            "tp1": trade.tp1_price,
            "tp2": trade.tp2_price,
            "lot_size": trade.lot_size,
            "outcome": outcome,
            "final_pips": exact_pips,
            "pnl_usd": exact_pnl,
            "entry_time": trade.entry_time,
            "exit_time": datetime.now(PKT_TZ).strftime("%Y-%m-%d %H:%M PKT")
        }
        self.trade_history.append(record)
        if trade in self.active_trades:
            self.active_trades.remove(trade)
        self.save_journal()

    def open_from_strategy_eval(self, eval_result: Dict[str, Any]):
        """Opens the next trade continuously all day strictly when strategy_engine confirms all Meiraj rules."""
        if self.active_trades:
            return

        setup = eval_result.get("setup", {})
        candles_5m = eval_result.get("candles_5m", [])
        candle_ts = int(candles_5m[-2].get("time_ms", 0)) if len(candles_5m) >= 2 else int(datetime.now(PKT_TZ).timestamp() * 1000)

        if not setup.get("has_trade"):
            self.last_scan_status = setup.get("status", "NO_TRADE_WAITING")
            self.save_journal()
            return

        # Anti-Overtrading Cooldown: minimum 15 mins (900000 ms / 3 closed 5M bars) between new entries
        if self.last_trade_candle_ts and (candle_ts - self.last_trade_candle_ts) < 900000:
            self.last_scan_status = "COOLDOWN_ANTI_OVERTRADING"
            self.save_journal()
            return

        next_num = len(self.trade_history) + 1
        new_trade = ActiveTrade(
            trade_id=f"MEIRAJ_{next_num:03d}",
            trade_number=next_num,
            symbol="OANDA:XAUUSD",
            direction=setup["direction"],
            setup_name=f"{setup['setup_name']} (#{next_num}/50)",
            entry_price=setup["entry"],
            current_price=setup["current_price"],
            sl_price=setup["stop_loss"],
            original_sl=setup["stop_loss"],
            be_trigger_price=setup["be_trigger"],
            is_be_locked=False,
            tp1_price=setup["tp1"],
            is_tp1_hit=False,
            tp2_price=setup["tp2"],
            lot_size=setup["recommended_lot"],
            floating_pips=0.0,
            floating_pnl_usd=0.0,
            peak_pips_profit=0.0,
            status="RUNNING_ACTIVE",
            confluences=setup.get("confluences", []),
            entry_time=datetime.now(PKT_TZ).strftime("%Y-%m-%d %H:%M PKT")
        )
        self.active_trades.append(new_trade)
        self.last_trade_candle_ts = candle_ts
        self.last_scan_status = f"TRADE_#{next_num}_ACTIVE"
        self.save_journal()
        return new_trade

    def scan_and_open_next_trade(
        self,
        current_price: float,
        ltf_range: Any,
        htf_range: Any,
        candles_5m: List[Dict[str, float]],
        is_news_safe: bool,
        expected_dir: str = "SELL",
    ):
        """Strict Meiraj Autonomous Scanner: only opens a trade when Edge + Sweep + 5m Close Confirmation align."""
        if self.active_trades or len(self.trade_history) >= 50:
            return

        if not is_news_safe:
            self.last_scan_status = "NEWS_LOCKOUT_PAUSED"
            return

        if not candles_5m or len(candles_5m) < 3:
            self.last_scan_status = "WAITING_CANDLE_FEED"
            return

        # Last fully closed 5m candle is [-2] ([-1] is still forming)
        closed_c = candles_5m[-2]
        candle_ts = int(closed_c.get("time_ms", 0))

        # Cooldown: at least 90 minutes (5400000 ms) between trade entries to strictly prevent 5m overtrading
        if self.last_trade_candle_ts and (candle_ts - self.last_trade_candle_ts) < 5400000:
            self.last_scan_status = "COOLDOWN_ANTI_OVERTRADING"
            return

        range_top = ltf_range.range_top
        range_bottom = ltf_range.range_bottom
        range_eq = ltf_range.equilibrium_50
        wick_high = ltf_range.wick_high_bsl

        # Strict Edge-to-Edge check: top 25% (>= 75%) for SELL or bottom 25% (<= 25%) for BUY — zero mid-range
        range_span = max(range_top - range_bottom, 2.0)
        premium_threshold = range_bottom + (range_span * 0.75)
        discount_threshold = range_bottom + (range_span * 0.25)

        c_obj = CandleData(
            open=closed_c["open"],
            high=closed_c["high"],
            low=closed_c["low"],
            close=closed_c["close"],
            volume=closed_c.get("volume", 0.0),
        )
        c_eval = confirmation_engine.evaluate_candle(c_obj, reference_level=range_top, expected_direction=expected_dir)

        if expected_dir == "SELL":
            in_edge = (current_price >= premium_threshold) or (closed_c["high"] >= range_top - 1.5)
            bearish_close = closed_c["close"] < closed_c["open"]
            sweep_and_reject = c_eval.is_valid_reversal_trigger or (c_eval.is_valid_continuation_trigger and bearish_close)

            if not in_edge:
                self.last_scan_status = f"WAITING_FOR_RANGE_TOP_EDGE (Price {current_price:.2f} < {premium_threshold:.2f})"
                return
            if not (bearish_close and sweep_and_reject):
                self.last_scan_status = f"WAITING_5M_BEARISH_CONFIRMATION ({c_eval.candle_type})"
                return

            sl_price = round(max(wick_high, closed_c["high"]) + 2.00, 2)
            # Enforce max 65p risk cap
            if (sl_price - current_price) > 6.5:
                sl_price = round(current_price + 6.00, 2)

            be_trigger = round(current_price - 3.00, 2)
            tp1 = round(min(range_eq, current_price - 5.00), 2)
            tp2 = round(min(range_bottom, current_price - 10.00), 2)

            next_num = len(self.trade_history) + 1
            new_trade = ActiveTrade(
                trade_id=f"MEIRAJ_{next_num:03d}",
                trade_number=next_num,
                symbol="OANDA:XAUUSD",
                direction="SELL",
                setup_name=f"Meiraj Live Edge-to-Edge Short (#{next_num}/50)",
                entry_price=round(current_price, 2),
                current_price=round(current_price, 2),
                sl_price=sl_price,
                original_sl=sl_price,
                be_trigger_price=be_trigger,
                is_be_locked=False,
                tp1_price=tp1,
                is_tp1_hit=False,
                tp2_price=tp2,
                lot_size=0.01,
                floating_pips=0.0,
                floating_pnl_usd=0.0,
                peak_pips_profit=0.0,
                status="RUNNING_ACTIVE",
                confluences=[
                    "4H Trend Bearish Aligned (No Counter-Trend)",
                    f"Edge Location Validated (>= {premium_threshold:.2f})",
                    f"5M Closed Confirmation: {c_eval.candle_type}",
                    "Forex Factory News Clear"
                ],
                entry_time=datetime.now(PKT_TZ).strftime("%Y-%m-%d %H:%M PKT")
            )
            self.active_trades.append(new_trade)
            self.last_trade_candle_ts = candle_ts
            self.last_scan_status = f"TRADE_#{next_num}_ACTIVE"
            self.save_journal()

        elif expected_dir == "BUY":
            in_edge = (current_price <= discount_threshold) or (closed_c["low"] <= range_bottom + 1.5)
            bullish_close = closed_c["close"] > closed_c["open"]
            sweep_and_reject = c_eval.is_valid_reversal_trigger or (c_eval.is_valid_continuation_trigger and bullish_close)

            if not in_edge or not (bullish_close and sweep_and_reject):
                self.last_scan_status = f"WAITING_5M_BULLISH_EDGE_CONFIRMATION"
                return

            sl_price = round(min(ltf_range.wick_low_ssl, closed_c["low"]) - 2.00, 2)
            if (current_price - sl_price) > 6.5:
                sl_price = round(current_price - 6.00, 2)

            next_num = len(self.trade_history) + 1
            new_trade = ActiveTrade(
                trade_id=f"MEIRAJ_{next_num:03d}",
                trade_number=next_num,
                symbol="OANDA:XAUUSD",
                direction="BUY",
                setup_name=f"Meiraj Live Edge-to-Edge Long (#{next_num}/50)",
                entry_price=round(current_price, 2),
                current_price=round(current_price, 2),
                sl_price=sl_price,
                original_sl=sl_price,
                be_trigger_price=round(current_price + 3.00, 2),
                is_be_locked=False,
                tp1_price=round(max(range_eq, current_price + 5.00), 2),
                is_tp1_hit=False,
                tp2_price=round(max(range_top, current_price + 10.00), 2),
                lot_size=0.01,
                floating_pips=0.0,
                floating_pnl_usd=0.0,
                peak_pips_profit=0.0,
                status="RUNNING_ACTIVE",
                confluences=[
                    "4H Trend Bullish Aligned",
                    f"Discount Edge Validated (<= {discount_threshold:.2f})",
                    f"5M Closed Confirmation: {c_eval.candle_type}",
                    "Forex Factory News Clear"
                ],
                entry_time=datetime.now(PKT_TZ).strftime("%Y-%m-%d %H:%M PKT")
            )
            self.active_trades.append(new_trade)
            self.last_trade_candle_ts = candle_ts
            self.last_scan_status = f"TRADE_#{next_num}_ACTIVE"
            self.save_journal()

    def get_milestone_stats(self) -> Dict[str, Any]:
        total_target = 50
        completed = len(self.trade_history)
        wins = sum(1 for t in self.trade_history if t.get("outcome") == "WIN")
        bes = sum(1 for t in self.trade_history if t.get("outcome") == "BREAK_EVEN")
        losses = sum(1 for t in self.trade_history if t.get("outcome") == "LOSS")

        total_pips = sum(t.get("final_pips", 0) for t in self.trade_history)
        total_pnl = sum(t.get("pnl_usd", 0) for t in self.trade_history)
        win_rate = round((wins / completed) * 100, 1) if completed > 0 else 0.0

        return {
            "total_target": total_target,
            "completed_count": completed,
            "current_trade_number": completed + 1 if completed < 50 else 50,
            "wins": wins,
            "break_evens": bes,
            "losses": losses,
            "win_rate_pct": win_rate,
            "total_pips_banked": round(total_pips, 1),
            "net_pnl_usd": round(total_pnl, 2),
            "scanner_status": self.last_scan_status,
            "active_trade": self.active_trades[0].dict() if self.active_trades else None,
            "completed_trades": self.trade_history
        }


trade_manager = TradeManager()
