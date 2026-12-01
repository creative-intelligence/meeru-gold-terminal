import React, { useState } from 'react';
import { Target, TrendingDown, TrendingUp, Copy, Check, Eye, EyeOff } from 'lucide-react';

interface ChartOverlayProps {
  theme?: 'dark' | 'light';
  setup?: any;
  ranges?: any;
}

export const TradingViewChartOverlay: React.FC<ChartOverlayProps> = ({ theme = 'dark', setup, ranges }) => {
  const [direction, setDirection] = useState<'SHORT' | 'LONG'>(setup?.direction === 'BUY' ? 'LONG' : 'SHORT');
  const [isVisible, setIsVisible] = useState(true);
  const [isCopied, setIsCopied] = useState(false);

  const isShort = direction === 'SHORT';
  const livePx = Number(setup?.current_price || ranges?.current_price || 0);
  const ltfTop = Number(ranges?.ltf_range?.range_top || livePx);
  const ltfBottom = Number(ranges?.ltf_range?.range_bottom || livePx);

  const entryPrice = Number(setup?.entry || (isShort ? ltfTop : ltfBottom) || livePx);
  const slPrice = Number(setup?.stop_loss || (isShort ? entryPrice + 6.0 : entryPrice - 6.0));
  const beLockPrice = Number(setup?.be_trigger || (isShort ? entryPrice - 3.0 : entryPrice + 3.0));
  const tpPrice = Number(setup?.tp2 || (isShort ? ltfBottom : ltfTop));

  const riskPips = Math.abs(entryPrice - slPrice) * 10;
  const rewardPips = Math.abs(entryPrice - tpPrice) * 10;
  const rrRatio = riskPips > 0 ? (rewardPips / riskPips).toFixed(2) : '0.00';

  const maxPrice = Number(ranges?.htf_range?.range_top || Math.max(slPrice, tpPrice, entryPrice) + 5);
  const minPrice = Number(ranges?.htf_range?.range_bottom || Math.min(slPrice, tpPrice, entryPrice) - 5);
  const priceToYPercent = (price: number): number => {
    const pct = ((maxPrice - price) / (maxPrice - minPrice)) * 100;
    return Math.max(8, Math.min(92, pct));
  };

  const entryY = priceToYPercent(entryPrice);
  const slY = priceToYPercent(slPrice);
  const beY = priceToYPercent(beLockPrice);
  const tpY = priceToYPercent(tpPrice);

  const copyPineScript = () => {
    const pineCode = `//@version=5
indicator("Meiraj Clean Trade Setup [MEERU GOLD]", overlay=true)

// ${direction} TRADE RANGE (ENTRY, SL, TP)
var box sl_zone = box.new(bar_index, ${slPrice}, bar_index + 25, ${entryPrice}, border_color=color.red, bgcolor=color.new(color.red, 80))
var box tp_zone = box.new(bar_index, ${entryPrice}, bar_index + 25, ${tpPrice}, border_color=color.green, bgcolor=color.new(color.green, 80))
var line entry_l = line.new(bar_index, ${entryPrice}, bar_index + 25, ${entryPrice}, color=color.yellow, width=2)
var line be_l = line.new(bar_index, ${beLockPrice}, bar_index + 25, ${beLockPrice}, color=color.aqua, width=1, style=line.style_dashed)
var label lbl = label.new(bar_index + 12, ${entryPrice}, "${direction} TRADE\\nEntry: ${entryPrice}\\nSL: ${slPrice}\\nTP: ${tpPrice}\\nBE Lock (+30p): ${beLockPrice}", color=color.black, textcolor=color.yellow, style=label.style_label_center)`;

    navigator.clipboard.writeText(pineCode);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between overflow-hidden">
      {/* Top Floating Mini-Switch Toolbar */}
      <div className="p-2 flex items-center justify-between pointer-events-auto">
        <div className="flex items-center gap-1.5 bg-black/85 backdrop-blur-md px-2 py-1 rounded-xl border border-slate-700/80 shadow-lg">
          {/* Toggle Visibility */}
          <button
            onClick={() => setIsVisible(!isVisible)}
            className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10 transition"
            title="Toggle Trade Tool on Chart"
          >
            {isVisible ? <Eye className="w-3.5 h-3.5 text-gold-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
          </button>

          <div className="h-3.5 w-[1px] bg-slate-700" />

          {/* Short / Long Position Tool Toggle */}
          <button
            onClick={() => setDirection('SHORT')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
              isShort
                ? 'bg-red-600 text-white shadow-[0_0_10px_rgba(239,68,68,0.5)]'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>Short Position</span>
          </button>

          <button
            onClick={() => setDirection('LONG')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
              !isShort
                ? 'bg-emerald-600 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Long Position</span>
          </button>
        </div>

        {/* Copy Pine Script Button for TradingView */}
        <button
          onClick={copyPineScript}
          className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-black/85 hover:bg-black text-gold-400 border border-gold-500/50 flex items-center gap-1.5 transition shadow-lg pointer-events-auto"
          title="Copy to TradingView Pine Script"
        >
          {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{isCopied ? 'Copied!' : 'Copy to TradingView'}</span>
        </button>
      </div>

      {/* Pure TradingView Forecasting Position Tool (Range from Entry to SL & TP) */}
      {isVisible && (
        <div className="relative flex-1 w-full pointer-events-none">
          {/* Horizontal Full-Width Boundary Lines */}
          {/* 1. Stop Loss Level Line */}
          <div
            className="absolute left-0 right-0 flex items-center justify-between pointer-events-none"
            style={{ top: `${slY}%` }}
          >
            <div className="flex-1 h-[1.5px] bg-red-500/80 shadow-[0_0_6px_rgba(239,68,68,0.6)]" />
            <div className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-red-950 text-red-200 border border-red-500 mr-2 shadow">
              SL: {slPrice.toFixed(2)} (-{riskPips} pips)
            </div>
          </div>

          {/* 2. Point A Entry Level Line */}
          <div
            className="absolute left-0 right-0 flex items-center justify-between pointer-events-none"
            style={{ top: `${entryY}%` }}
          >
            <div className="flex-1 h-[2px] bg-gold-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
            <div className="px-2 py-0.5 rounded text-[10px] font-mono font-extrabold bg-black text-gold-400 border border-gold-400 mr-2 shadow">
              ENTRY: {entryPrice.toFixed(2)}
            </div>
          </div>

          {/* 3. Mandatory +30 Pip BE Lock Line */}
          <div
            className="absolute left-0 right-0 flex items-center justify-between pointer-events-none"
            style={{ top: `${beY}%` }}
          >
            <div className="flex-1 h-[1px] border-t border-dashed border-cyan-400 opacity-80" />
            <div className="px-2 py-0.5 rounded text-[9px] font-mono font-semibold bg-cyan-950 text-cyan-300 border border-cyan-500/60 mr-2 shadow">
              BE Lock: {beLockPrice.toFixed(2)} (+30p)
            </div>
          </div>

          {/* 4. Take Profit Level Line */}
          <div
            className="absolute left-0 right-0 flex items-center justify-between pointer-events-none"
            style={{ top: `${tpY}%` }}
          >
            <div className="flex-1 h-[1.5px] bg-emerald-500/80 shadow-[0_0_6px_rgba(16,185,129,0.6)]" />
            <div className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950 text-emerald-200 border border-emerald-500 mr-2 shadow">
              TP: {tpPrice.toFixed(2)} (+{rewardPips} pips)
            </div>
          </div>

          {/* TradingView Native Shaded Position Tool Box (Between 25% and 75% width) */}
          <div
            className="absolute left-[25%] right-[25%] pointer-events-none flex flex-col transition-all duration-300"
            style={{
              top: `${Math.min(slY, tpY)}%`,
              height: `${Math.abs(tpY - slY)}%`
            }}
          >
            {isShort ? (
              // SHORT POSITION BOX
              <div className="relative w-full h-full flex flex-col">
                {/* Red Stop Loss Zone (Top) */}
                <div
                  className="w-full border-2 border-red-500/90 bg-red-600/20 rounded-t-lg backdrop-blur-[1px]"
                  style={{ height: `${Math.abs(entryY - slY)}%` }}
                />

                {/* Entry Center Bar with Handles */}
                <div className="w-full h-1 bg-gold-400 relative flex items-center justify-between shadow-[0_0_10px_rgba(245,158,11,0.9)]">
                  <div className="w-3 h-3 rounded-full bg-white border-2 border-gold-600 -ml-1.5 shadow" />
                  
                  {/* Subtle Clean Center Stats Badge */}
                  <div className="px-3 py-1 bg-institutional-950/95 text-gold-400 text-xs font-mono font-extrabold rounded-lg border border-gold-500/70 shadow-xl pointer-events-auto">
                    <span>SHORT • R:R 1:{rrRatio} • Target +{rewardPips}p</span>
                  </div>

                  <div className="w-3 h-3 rounded-full bg-white border-2 border-gold-600 -mr-1.5 shadow" />
                </div>

                {/* Green Take Profit Zone (Bottom) */}
                <div
                  className="w-full border-2 border-emerald-500/90 bg-emerald-600/20 rounded-b-lg backdrop-blur-[1px]"
                  style={{ height: `${Math.abs(tpY - entryY)}%` }}
                />
              </div>
            ) : (
              // LONG POSITION BOX
              <div className="relative w-full h-full flex flex-col">
                {/* Green Take Profit Zone (Top) */}
                <div
                  className="w-full border-2 border-emerald-500/90 bg-emerald-600/20 rounded-t-lg backdrop-blur-[1px]"
                  style={{ height: `${Math.abs(tpY - entryY)}%` }}
                />

                {/* Entry Center Bar with Handles */}
                <div className="w-full h-1 bg-gold-400 relative flex items-center justify-between shadow-[0_0_10px_rgba(245,158,11,0.9)]">
                  <div className="w-3 h-3 rounded-full bg-white border-2 border-gold-600 -ml-1.5 shadow" />
                  
                  {/* Subtle Clean Center Stats Badge */}
                  <div className="px-3 py-1 bg-institutional-950/95 text-gold-400 text-xs font-mono font-extrabold rounded-lg border border-gold-500/70 shadow-xl pointer-events-auto">
                    <span>LONG • R:R 1:{rrRatio} • Target +{rewardPips}p</span>
                  </div>

                  <div className="w-3 h-3 rounded-full bg-white border-2 border-gold-600 -mr-1.5 shadow" />
                </div>

                {/* Red Stop Loss Zone (Bottom) */}
                <div
                  className="w-full border-2 border-red-500/90 bg-red-600/20 rounded-b-lg backdrop-blur-[1px]"
                  style={{ height: `${Math.abs(entryY - slY)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
