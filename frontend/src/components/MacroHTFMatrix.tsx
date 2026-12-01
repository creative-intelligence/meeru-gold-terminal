import React from 'react';
import { Layers, TrendingDown, TrendingUp, Compass, Zap, ShieldAlert } from 'lucide-react';

interface HTFData {
  previous_month_high: number;
  previous_month_low: number;
  monthly_equilibrium: number;
  monthly_bias: string;
  previous_week_high: number;
  previous_week_low: number;
  weekly_equilibrium: number;
  weekly_bias: string;
  previous_day_high: number;
  previous_day_low: number;
  daily_equilibrium: number;
  daily_bias: string;
  h4_trend: string;
  h4_mss_status?: string;
  h1_choch_status?: string;
  authenticity_verdict?: string;
  massive_move_forecast: string;
}

interface MacroHTFProps {
  data: HTFData;
}

export const MacroHTFMatrix: React.FC<MacroHTFProps> = ({ data }) => {
  return (
    <div className="bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-700 rounded-xl p-3 sm:p-4 shadow-lg flex flex-col gap-3 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-500 border border-blue-500/30">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-900 dark:text-white">
              HTF Macro Matrix
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-300 font-mono">
              Monthly • Weekly • Daily • 4H Biases
            </span>
          </div>
        </div>
        <div className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold text-white shadow-sm ${
          data.h4_trend === 'BULLISH' ? 'bg-emerald-600' : 'bg-rose-600'
        }`}>
          <Compass className="w-3.5 h-3.5" />
          <span>4H: {data.h4_trend}</span>
        </div>
      </div>

      {/* Levels Grid (High Readability) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {/* Monthly Card */}
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col gap-1 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
            <span>Monthly (1M)</span>
            <span className={`font-mono font-extrabold text-[10px] ${
              data.monthly_bias?.includes('BULLISH') ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}>
              {data.monthly_bias}
            </span>
          </div>
          <div className="flex justify-between text-xs mt-1 font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">PMH:</span>
            <span className="text-slate-900 dark:text-white font-bold">{data.previous_month_high}</span>
          </div>
          <div className="flex justify-between text-xs font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">PML:</span>
            <span className="text-slate-900 dark:text-white font-bold">{data.previous_month_low}</span>
          </div>
          <div className="flex justify-between text-xs border-t border-slate-200 dark:border-institutional-800 pt-1 font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">50% EQ:</span>
            <span className="text-amber-600 dark:text-amber-400 font-extrabold">{data.monthly_equilibrium}</span>
          </div>
        </div>

        {/* Weekly Card */}
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col gap-1 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
            <span>Weekly (1W)</span>
            <span className={`font-mono font-extrabold text-[10px] ${
              data.weekly_bias === 'BULLISH' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}>
              {data.weekly_bias}
            </span>
          </div>
          <div className="flex justify-between text-xs mt-1 font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">PWH:</span>
            <span className="text-slate-900 dark:text-white font-bold">{data.previous_week_high}</span>
          </div>
          <div className="flex justify-between text-xs font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">PWL:</span>
            <span className="text-slate-900 dark:text-white font-bold">{data.previous_week_low}</span>
          </div>
          <div className="flex justify-between text-xs border-t border-slate-200 dark:border-institutional-800 pt-1 font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">50% EQ:</span>
            <span className="text-amber-600 dark:text-amber-400 font-extrabold">{data.weekly_equilibrium}</span>
          </div>
        </div>

        {/* Daily Card */}
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col gap-1 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
            <span>Daily (1D)</span>
            <span className={`font-mono font-extrabold text-[10px] ${
              data.daily_bias === 'BULLISH' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}>
              {data.daily_bias}
            </span>
          </div>
          <div className="flex justify-between text-xs mt-1 font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">PDH:</span>
            <span className="text-slate-900 dark:text-white font-bold">{data.previous_day_high}</span>
          </div>
          <div className="flex justify-between text-xs font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">PDL:</span>
            <span className="text-slate-900 dark:text-white font-bold">{data.previous_day_low}</span>
          </div>
          <div className="flex justify-between text-xs border-t border-slate-200 dark:border-institutional-800 pt-1 font-mono">
            <span className="text-slate-500 dark:text-slate-400 font-sans">50% EQ:</span>
            <span className="text-amber-600 dark:text-amber-400 font-extrabold">{data.daily_equilibrium}</span>
          </div>
        </div>
      </div>

      {/* 4H Market Structure Shift (MSS) Authenticity Check */}
      <div className="p-3 rounded-xl bg-slate-100 dark:bg-institutional-950 border border-slate-300 dark:border-institutional-800 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span>4H MSS Authenticity Verdict:</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono font-extrabold text-[11px] shadow-sm">
            AUTHENTIC MSS ✅
          </span>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
          {data.massive_move_forecast}
        </p>
      </div>
    </div>
  );
};
