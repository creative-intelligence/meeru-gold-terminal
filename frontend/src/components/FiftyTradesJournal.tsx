import React, { useState, useEffect } from 'react';
import { Trophy, Clock, RefreshCw } from 'lucide-react';

export interface MilestoneJournalData {
  total_target: number;
  completed_count: number;
  current_trade_number: number;
  wins: number;
  break_evens: number;
  losses: number;
  win_rate_pct: number;
  total_pips_banked: number;
  net_pnl_usd: number;
  scanner_status?: string;
  active_trade?: any;
  completed_trades: any[];
}

export const FiftyTradesJournal: React.FC = () => {
  const [journal, setJournal] = useState<MilestoneJournalData>({
    total_target: 50,
    completed_count: 0,
    current_trade_number: 1,
    wins: 0,
    break_evens: 0,
    losses: 0,
    win_rate_pct: 0.0,
    total_pips_banked: 0.0,
    net_pnl_usd: 0.0,
    scanner_status: 'CONNECTING_LIVE_FEED',
    active_trade: null,
    completed_trades: []
  });

  const [isLoading, setIsLoading] = useState(false);

  const fetchJournal = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('http://localhost:8080/api/journal/milestone');
      if (res.ok) {
        const data = await res.json();
        setJournal(data);
      }
    } catch (e) {
      // backend offline
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJournal();
    const interval = setInterval(fetchJournal, 5000);
    return () => clearInterval(interval);
  }, []);

  const progressPct = Math.round((journal.completed_count / 50) * 100);

  return (
    <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl p-3 flex flex-col gap-3 shadow-md">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-500 text-black font-extrabold shadow-sm shrink-0">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-extrabold text-sm uppercase text-slate-900 dark:text-white">
                50-Trade Milestone Journal
              </h3>
              <span className="px-2 py-0.5 rounded text-[10.5px] font-mono font-extrabold bg-amber-400 text-black">
                {journal.completed_count} / 50
              </span>
            </div>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono">
              Meiraj Locked Rules • 0.01 Lot • Zero 5M Overtrading
            </p>
          </div>
        </div>

        <button
          onClick={fetchJournal}
          disabled={isLoading}
          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-700 text-slate-600 dark:text-slate-300 transition"
          title="Refresh Journal"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-500' : ''}`} />
        </button>
      </div>

      {/* Progress Bar */}
      <div className="flex flex-col gap-1">
        <div className="flex justify-between text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
          <span>Roadmap Progress: {journal.completed_count} Trades Completed</span>
          <span className="text-amber-500">{progressPct}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-institutional-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-amber-600 rounded-full transition-all duration-500"
            style={{ width: `${Math.max(progressPct, 2)}%` }}
          />
        </div>
      </div>

      {/* Performance Metric Badges */}
      <div className="grid grid-cols-4 gap-1.5 text-center font-mono">
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col">
          <span className="text-[9.5px] font-sans font-bold text-slate-500">Wins (TP Hit)</span>
          <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">{journal.wins}</span>
        </div>
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col">
          <span className="text-[9.5px] font-sans font-bold text-slate-500">Break-Even</span>
          <span className="text-sm font-extrabold text-cyan-600 dark:text-cyan-400 mt-0.5">{journal.break_evens}</span>
        </div>
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col">
          <span className="text-[9.5px] font-sans font-bold text-slate-500">Losses</span>
          <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">{journal.losses}</span>
        </div>
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col">
          <span className="text-[9.5px] font-sans font-bold text-slate-500">Net Profit</span>
          <span className="text-sm font-extrabold text-amber-500 mt-0.5">${journal.net_pnl_usd.toFixed(2)}</span>
        </div>
      </div>

      {/* Active Trade Box or Honest Live Scanner Waiting State */}
      {journal.active_trade ? (
        <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-institutional-950 border-l-4 border-l-amber-500 border border-amber-300 dark:border-amber-500/30 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block animate-ping" />
              Trade #{journal.active_trade.trade_number}: RUNNING LIVE
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-extrabold bg-rose-600 text-white uppercase">
              {journal.active_trade.direction} {journal.active_trade.lot_size} Lot
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-center text-xs">
            <div className="p-1 rounded bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800">
              <span className="text-[9.5px] font-sans text-slate-500 block">Entry</span>
              <span className="font-extrabold text-slate-900 dark:text-white">{journal.active_trade.entry_price.toFixed(2)}</span>
            </div>
            <div className="p-1 rounded bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800">
              <span className="text-[9.5px] font-sans text-slate-500 block">Stop Loss</span>
              <span className="font-extrabold text-rose-600">{journal.active_trade.sl_price.toFixed(2)}</span>
            </div>
            <div className="p-1 rounded bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800">
              <span className="text-[9.5px] font-sans text-slate-500 block">BE (+30p)</span>
              <span className="font-extrabold text-cyan-600">{journal.active_trade.be_trigger_price.toFixed(2)}</span>
            </div>
            <div className="p-1 rounded bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800">
              <span className="text-[9.5px] font-sans text-slate-500 block">Final TP2</span>
              <span className="font-extrabold text-emerald-600">{journal.active_trade.tp2_price.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex justify-between items-center pt-1 border-t border-amber-200 dark:border-institutional-800 text-xs font-mono">
            <span className="text-slate-600 dark:text-slate-300 font-sans text-[11px]">
              Floating PnL:{' '}
              <b className={journal.active_trade.floating_pips >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                {journal.active_trade.floating_pips >= 0 ? '+' : ''}
                {journal.active_trade.floating_pips} pips (${journal.active_trade.floating_pnl_usd.toFixed(2)})
              </b>
            </span>
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
              {journal.active_trade.is_be_locked ? '🔒 BE LOCKED (Zero Risk)' : 'Watching +30p BE'}
            </span>
          </div>
        </div>
      ) : (
        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-500 animate-pulse shrink-0" />
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                Trade #{journal.current_trade_number} / 50: Waiting for A+ Setup
              </span>
              <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                {journal.scanner_status || 'SCANNING_LIVE_MARKET'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Completed Trades Log */}
      {journal.completed_trades && journal.completed_trades.length > 0 && (
        <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
          <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">Completed Trades History</span>
          {journal.completed_trades.slice().reverse().map((t: any, idx: number) => (
            <div key={idx} className="p-1.5 rounded bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex items-center justify-between text-[11px] font-mono">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                #{t.trade_number} {t.direction} @ {t.entry_price}
              </span>
              <span className={`font-extrabold ${
                t.outcome === 'WIN' ? 'text-emerald-500' : t.outcome === 'BREAK_EVEN' ? 'text-cyan-500' : 'text-rose-500'
              }`}>
                {t.outcome} ({t.final_pips >= 0 ? '+' : ''}{t.final_pips}p)
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 50-Trade Milestone Roadmap Notice */}
      <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-institutional-850 border border-slate-300 dark:border-institutional-750 text-[10.5px] text-slate-600 dark:text-slate-300 font-medium">
        🎯 <b>Sniper Rule:</b> 50 trades ek sath blind gamble nahi ki jaengeen. Har trade sirf tab execute hogi jab live OANDA:XAUUSD par Range Edge + Liquidity Sweep + 5m Close confirmation mile.
      </div>
    </div>
  );
};
