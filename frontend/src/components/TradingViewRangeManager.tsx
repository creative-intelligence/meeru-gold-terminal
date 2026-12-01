import React, { useState } from 'react';
import { Target, Layers, Copy, Check, TrendingDown, TrendingUp, Sparkles, Hash, Type, Compass } from 'lucide-react';

interface RangeManagerProps {
  theme?: 'dark' | 'light';
}

export const TradingViewRangeManager: React.FC<RangeManagerProps> = ({ theme = 'dark' }) => {
  const isDark = theme === 'dark';
  const [activeTool, setActiveTool] = useState<'hline' | 'position' | 'fib' | 'text'>('hline');
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const copyValue = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  return (
    <div className="w-full shrink-0 bg-slate-100 dark:bg-institutional-950 border-b border-slate-300 dark:border-institutional-750 p-1.5 flex flex-col gap-1.5 z-20 transition-colors">
      {/* Top Selector Bar: TradingView's 4 Core Native Tools */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
        {/* Tool Selectors */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <span className="text-[10px] font-mono font-extrabold text-slate-500 dark:text-slate-400 uppercase hidden sm:inline">
            TV Tools:
          </span>

          {/* 1. Horizontal Line Tool */}
          <button
            onClick={() => setActiveTool('hline')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTool === 'hline'
                ? 'bg-rose-600 text-white shadow ring-1 ring-rose-400'
                : 'bg-white dark:bg-institutional-850 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-institutional-700 hover:text-black dark:hover:text-white'
            }`}
          >
            <span className="font-mono text-sm font-extrabold">—</span>
            <span>Horizontal Line (Alt+H)</span>
          </button>

          {/* 2. Long / Short Position Tool */}
          <button
            onClick={() => setActiveTool('position')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTool === 'position'
                ? 'bg-amber-400 text-black shadow font-extrabold ring-1 ring-amber-500'
                : 'bg-white dark:bg-institutional-850 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-institutional-700 hover:text-black dark:hover:text-white'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Short / Long Tool</span>
          </button>

          {/* 3. Fib Retracement Tool */}
          <button
            onClick={() => setActiveTool('fib')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTool === 'fib'
                ? 'bg-cyan-500 text-black shadow font-extrabold ring-1 ring-cyan-400'
                : 'bg-white dark:bg-institutional-850 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-institutional-700 hover:text-black dark:hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Fib Retracement (Alt+F)</span>
          </button>

          {/* 4. Text Tool */}
          <button
            onClick={() => setActiveTool('text')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTool === 'text'
                ? 'bg-purple-600 text-white shadow ring-1 ring-purple-400'
                : 'bg-white dark:bg-institutional-850 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-institutional-700 hover:text-black dark:hover:text-white'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Text Tool (T)</span>
          </button>
        </div>

        {/* Status / Feedback */}
        {copiedText && (
          <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1 animate-fadeIn">
            <Check className="w-3 h-3" />
            <span>Copied {copiedText}!</span>
          </span>
        )}
      </div>

      {/* Dynamic Active Tool Cheat-Sheet & Quick Values */}
      <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Tool 1: Horizontal Line Levels (Red HTF • White LTF) */}
        {activeTool === 'hline' && (
          <div className="flex flex-wrap items-center gap-3 w-full justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-400">
                🔴 RED HTF (4H/1H):
              </span>
              <button
                onClick={() => copyValue('3704.50', '4H High')}
                className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono font-bold text-[11px] hover:bg-rose-500 transition shadow-sm"
                title="Click to copy 4H High level"
              >
                4H High: 3,704.50
              </button>
              <button
                onClick={() => copyValue('3661.10', '1H High')}
                className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono font-bold text-[11px] hover:bg-rose-500 transition shadow-sm"
                title="Click to copy 1H High level"
              >
                1H High: 3,661.10
              </button>
              <button
                onClick={() => copyValue('3616.15', '1H Low')}
                className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono font-bold text-[11px] hover:bg-rose-500 transition shadow-sm"
                title="Click to copy 1H Friday Low level"
              >
                1H Low: 3,616.15
              </button>
              <button
                onClick={() => copyValue('3608.60', '4H Low')}
                className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono font-bold text-[11px] hover:bg-rose-500 transition shadow-sm"
                title="Click to copy 4H Low level"
              >
                4H Low: 3,608.60
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-300">
                ⚪ WHITE LTF (30M/15M):
              </span>
              <button
                onClick={() => copyValue('3646.35', 'LTF High')}
                className="px-2 py-0.5 rounded bg-slate-800 dark:bg-white text-white dark:text-black font-mono font-bold text-[11px] hover:bg-slate-700 dark:hover:bg-slate-100 transition shadow-sm"
                title="Click to copy 30M/15M High level"
              >
                LTF High: 3,646.35
              </button>
              <button
                onClick={() => copyValue('3625.00', 'LTF Low')}
                className="px-2 py-0.5 rounded bg-slate-800 dark:bg-white text-white dark:text-black font-mono font-bold text-[11px] hover:bg-slate-700 dark:hover:bg-slate-100 transition shadow-sm"
                title="Click to copy 30M/15M Low level"
              >
                LTF Low: 3,625.00
              </button>
            </div>
          </div>
        )}

        {/* Tool 2: Short / Long Position Tool Coordinates */}
        {activeTool === 'position' && (
          <div className="flex flex-wrap items-center gap-3 w-full justify-between font-mono text-[11px]">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-extrabold">
                SHORT POSITION
              </span>
              <button
                onClick={() => copyValue('3640.50', 'Entry')}
                className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/40 font-bold hover:bg-amber-500/30"
              >
                Entry: 3,640.50
              </button>
              <button
                onClick={() => copyValue('3646.50', 'Stop Loss')}
                className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 font-bold hover:bg-rose-500/30"
              >
                SL: 3,646.50 (60p)
              </button>
              <button
                onClick={() => copyValue('3616.15', 'Take Profit')}
                className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 font-bold hover:bg-emerald-500/30"
              >
                TP: 3,616.15 (243.5p)
              </button>
            </div>

            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-sans">
              <span><b>How to use:</b> Left Toolbar ➔ 7th Icon ➔ Short position ➔ Click on candle at 3,640.50</span>
            </div>
          </div>
        )}

        {/* Tool 3: Fibonacci Retracement Levels */}
        {activeTool === 'fib' && (
          <div className="flex flex-wrap items-center gap-3 w-full justify-between font-mono text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-bold text-cyan-600 dark:text-cyan-400">
                FIB ANCHORS:
              </span>
              <button
                onClick={() => copyValue('3646.35', 'Fib 100% High')}
                className="px-2 py-0.5 rounded bg-slate-200 dark:bg-institutional-800 text-slate-900 dark:text-white font-bold hover:bg-slate-300"
              >
                100% (High): 3,646.35
              </button>
              <button
                onClick={() => copyValue('3616.15', 'Fib 0% Low')}
                className="px-2 py-0.5 rounded bg-slate-200 dark:bg-institutional-800 text-slate-900 dark:text-white font-bold hover:bg-slate-300"
              >
                0% (Low): 3,616.15
              </button>
              <span className="text-amber-500 font-bold">
                🎯 61.8% OTE Reversal: 3,640.50
              </span>
              <span className="text-cyan-400 font-bold">
                50% EQ: 3,635.65
              </span>
            </div>

            <div className="text-slate-600 dark:text-slate-300 font-sans">
              <span>Drag from 3,616.15 up to 3,646.35 to verify 61.8% OTE</span>
            </div>
          </div>
        )}

        {/* Tool 4: Text Tool Annotations */}
        {activeTool === 'text' && (
          <div className="flex flex-wrap items-center gap-3 w-full justify-between font-mono text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-bold text-purple-600 dark:text-purple-400">
                ORDER BLOCK LABELS:
              </span>
              <button
                onClick={() => copyValue('4H BEARISH ORDER BLOCK (SUPPLY)', '4H OB Text')}
                className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold hover:bg-rose-500"
              >
                "4H Bearish OB (Supply)"
              </button>
              <button
                onClick={() => copyValue('4H BULLISH ORDER BLOCK (DEMAND)', '4H OB Text')}
                className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold hover:bg-rose-500"
              >
                "4H Bullish OB (Demand)"
              </button>
              <button
                onClick={() => copyValue('15M BREAKER SUPPLY SHELF', '15M Breaker Text')}
                className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold hover:bg-amber-400"
              >
                "15M Breaker Supply"
              </button>
            </div>

            <div className="text-slate-600 dark:text-slate-300 font-sans">
              <span>Click on chart with Text tool (T) and paste</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
