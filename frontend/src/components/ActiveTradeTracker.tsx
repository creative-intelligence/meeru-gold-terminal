import React from 'react';
import { ShieldCheck, Target, TrendingDown, TrendingUp, AlertCircle } from 'lucide-react';

interface ActiveTradeData {
  trade_id?: string;
  symbol?: string;
  direction?: string;
  entry_price?: number;
  current_price?: number;
  sl_price?: number;
  be_trigger_price?: number;
  is_be_locked?: boolean;
  tp1_price?: number;
  is_tp1_hit?: boolean;
  tp2_price?: number;
  lot_size?: number;
  floating_pips?: number;
  floating_pnl_usd?: number;
  peak_pips_profit?: number;
  status?: string;
}

interface ActiveTradeProps {
  trade?: ActiveTradeData | null;
}

export const ActiveTradeTracker: React.FC<ActiveTradeProps> = ({ trade }) => {
  if (!trade || trade.status === 'NO_ACTIVE_POSITION') {
    return (
      <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl px-2.5 sm:px-4 py-2 shadow-sm flex flex-wrap items-center justify-between gap-2 transition-colors">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-pulse shrink-0" />
          <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Active Position Manager:
          </span>
        </div>
        <span className="text-[10.5px] sm:text-xs font-mono font-bold bg-slate-100 dark:bg-institutional-950 text-slate-700 dark:text-slate-300 px-2 sm:px-3 py-1 rounded-lg border border-slate-200 dark:border-institutional-750">
          FLAT (0.00 Lots • Zero Capital at Risk)
        </span>
      </div>
    );
  }

  const isProfit = (trade.floating_pips || 0) >= 0;

  return (
    <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl p-3 shadow-md flex flex-col gap-2.5 transition-colors">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-institutional-800 pb-2">
        <div className="flex items-center gap-2">
          {trade.direction === 'SELL' ? (
            <div className="p-1.5 rounded-lg bg-rose-600 text-white shadow-sm">
              <TrendingDown className="w-4 h-4" />
            </div>
          ) : (
            <div className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-sm">
              <TrendingUp className="w-4 h-4" />
            </div>
          )}
          <div>
            <h3 className="font-extrabold text-xs sm:text-sm tracking-wide text-slate-900 dark:text-white uppercase">
              Live Trade: {trade.direction} {trade.lot_size || 0.01} Lot
            </h3>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-300 font-bold">
              {trade.symbol} • Entry: {trade.entry_price}
            </span>
          </div>
        </div>

        {/* PnL Display - Ultra High Contrast */}
        <div className="text-right">
          <div className={`text-base sm:text-lg font-mono font-extrabold ${isProfit ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`}>
            {isProfit ? '+' : ''}{trade.floating_pnl_usd} USD
          </div>
          <div className={`text-xs font-mono font-bold ${isProfit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {isProfit ? '+' : ''}{trade.floating_pips} pips (Peak: +{trade.peak_pips_profit} p)
          </div>
        </div>
      </div>

      {/* Break-Even Iron Lock Banner */}
      <div className={`p-2 rounded-lg border flex items-center justify-between text-xs font-bold ${
        trade.is_be_locked
          ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-800 dark:text-emerald-300'
          : 'bg-slate-100 dark:bg-institutional-950 border-slate-300 dark:border-institutional-800 text-slate-700 dark:text-slate-300'
      }`}>
        <div className="flex items-center gap-1.5">
          <ShieldCheck className={`w-4 h-4 ${trade.is_be_locked ? 'text-emerald-500' : 'text-slate-400'}`} />
          <span>{trade.is_be_locked ? 'IRON BREAK-EVEN LOCKED (100% RISK-FREE) 🔒' : 'Break-Even Trigger: +30 Pips'}</span>
        </div>
        <span className="font-mono font-extrabold text-slate-900 dark:text-white">{trade.be_trigger_price}</span>
      </div>

      {/* Target Progress Bar */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className={`p-2 rounded-lg border flex flex-col gap-0.5 ${
          trade.is_tp1_hit ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-slate-50 dark:bg-institutional-950 border-slate-200 dark:border-institutional-800'
        }`}>
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
            <span>TP1 (50% Bank):</span>
            <span className="font-extrabold text-slate-900 dark:text-white">{trade.is_tp1_hit ? 'BANKED ✅' : 'PENDING'}</span>
          </div>
          <span className="font-mono text-amber-500 dark:text-amber-400 font-extrabold">{trade.tp1_price}</span>
        </div>

        <div className="p-2 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col gap-0.5">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
            <span>TP2 Runner:</span>
            <span className="font-extrabold text-emerald-500">RUNNING 🚀</span>
          </div>
          <span className="font-mono text-amber-500 dark:text-amber-400 font-extrabold">{trade.tp2_price}</span>
        </div>
      </div>
    </div>
  );
};
