import React from 'react';
import { BellRing, ShieldAlert, ArrowDownRight, ArrowUpRight, Copy } from 'lucide-react';

interface SignalProps {
  signal?: {
    trade_id: string;
    symbol: string;
    direction: string;
    setup_name: string;
    entry_price: number;
    stop_loss: number;
    break_even_trigger: number;
    tp1_price: number;
    tp2_price: number;
    lot_size: number;
    is_half_risk_reload?: boolean;
    reload_phase?: string;
    authenticity_badge?: string;
    risk_pips: number;
    reward_tp1_pips: number;
    reward_tp2_pips: number;
    risk_reward_ratio: string;
    status: string;
  } | null;
}

export const SignalAlertCard: React.FC<SignalProps> = ({ signal }) => {
  if (!signal) return null;

  const isSell = signal.direction === 'SELL';

  const copyToClipboard = () => {
    const text = `🚨 MEIRAJ A+ GOLD SIGNAL 🚨\nDirection: ${signal.direction}\nEntry: ${signal.entry_price}\nSL: ${signal.stop_loss}\nBE: ${signal.break_even_trigger}\nTP1: ${signal.tp1_price}\nTP2: ${signal.tp2_price}\nRisk:Reward: ${signal.risk_reward_ratio}`;
    navigator.clipboard.writeText(text);
    alert('Signal copied to clipboard!');
  };

  return (
    <div className="bg-white dark:bg-institutional-900 border-2 border-gold-500 rounded-xl p-4 shadow-[0_0_20px_rgba(245,158,11,0.2)] dark:shadow-[0_0_30px_rgba(245,158,11,0.25)] flex flex-col gap-3 animate-pulse transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-2.5">
        <div className="flex items-center gap-2">
          <BellRing className="w-5 h-5 text-gold-500 dark:text-gold-400" />
          <div className="flex flex-col">
            <h3 className="font-bold text-sm tracking-wide text-gold-600 dark:text-gold-300 uppercase">
              {signal.setup_name}
            </h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono font-bold border border-emerald-300 dark:border-emerald-800">
                {signal.authenticity_badge || "4H MSS AUTHENTIC"}
              </span>
              {signal.is_half_risk_reload && (
                <span className="px-1.5 py-0.2 rounded bg-gold-100 dark:bg-gold-950 text-gold-800 dark:text-gold-300 text-[10px] font-mono font-bold border border-gold-300 dark:border-gold-800">
                  HALF-RISK RELOAD PROTOCOL (0.005 LOT)
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={copyToClipboard}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-700 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-institutional-600 transition"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy Alert</span>
        </button>
      </div>

      {/* Signal Parameters Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Direction & Sizing</span>
          <div className="flex items-center gap-1 font-bold text-sm">
            {isSell ? (
              <span className="text-red-500 dark:text-red-400 flex items-center gap-0.5"><ArrowDownRight className="w-4 h-4" /> SELL</span>
            ) : (
              <span className="text-emerald-500 dark:text-emerald-400 flex items-center gap-0.5"><ArrowUpRight className="w-4 h-4" /> BUY</span>
            )}
            <span className="text-slate-700 dark:text-slate-300 text-xs font-mono font-bold">({signal.lot_size} Lot)</span>
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Entry Level</span>
          <span className="font-mono text-sm font-bold text-slate-800 dark:text-slate-100">{signal.entry_price}</span>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Buffered Stop Loss</span>
          <span className="font-mono text-sm font-bold text-red-500 dark:text-red-400">{signal.stop_loss}</span>
          <span className="text-[10px] text-slate-500 font-mono">({signal.risk_pips} pips)</span>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Break-Even Trigger</span>
          <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">{signal.break_even_trigger}</span>
          <span className="text-[10px] text-slate-500 font-mono">(+30 pips)</span>
        </div>
      </div>

      {/* TP Targets */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-700 flex justify-between items-center">
          <span className="text-slate-600 dark:text-slate-400 font-semibold">TP1 (50% Partial Cash):</span>
          <span className="font-mono font-bold text-gold-600 dark:text-gold-400">{signal.tp1_price} (+{signal.reward_tp1_pips} p)</span>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-700 flex justify-between items-center">
          <span className="text-slate-600 dark:text-slate-400 font-semibold">TP2 (Macro Runner):</span>
          <span className="font-mono font-bold text-gold-600 dark:text-gold-400">{signal.tp2_price} (+{signal.reward_tp2_pips} p)</span>
        </div>
      </div>
    </div>
  );
};
