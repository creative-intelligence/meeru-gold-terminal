import React, { useState } from 'react';
import { Layers, Copy, Check, RefreshCw, Calendar } from 'lucide-react';

interface MarkedLevel {
  label: string;
  price: number;
  role: string;
  color: string;
}

interface KeyInstitutionalPoint {
  label: string;
  kind: string;
  timeframe: string;
  priority_rank?: number;
  tf_grade?: string;
  price: number;
  zone_high: number;
  zone_low: number;
  touches: number;
  status: string;
  distance_pips: number;
}

interface TimeframeMultiPoints {
  timeframe: string;
  color: string;
  range_top: number;
  range_bottom: number;
  equilibrium_50: number;
  wick_high_bsl: number;
  wick_low_ssl: number;
  span_pips: number;
  points: MarkedLevel[];
}

interface MTFRangeCardProps {
  rangeData?: {
    date_label?: string;
    current_price?: number;
    shared_1h_with_ltf?: boolean;
    h4_multi?: TimeframeMultiPoints;
    h1_multi?: TimeframeMultiPoints | null;
    ltf_shared_multi?: TimeframeMultiPoints;
    m5_internal_multi?: TimeframeMultiPoints | null;
    key_points?: KeyInstitutionalPoint[];
  } | null;
  onRefresh?: () => void;
  isLoading?: boolean;
}

export const MTFRangeCard: React.FC<MTFRangeCardProps> = ({
  rangeData,
  onRefresh,
  isLoading = false
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyPrice = (price: number, key: string) => {
    navigator.clipboard.writeText(price.toFixed(2));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  if (!rangeData || !rangeData.h4_multi || !rangeData.ltf_shared_multi) {
    return (
      <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-center shadow-md">
        <RefreshCw className="w-5 h-5 text-amber-500 animate-spin" />
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
          Fetching Live Daily Ranges (OANDA:XAUUSD)...
        </span>
      </div>
    );
  }

  const renderTFPointsBlock = (tfData: TimeframeMultiPoints, isHTF: boolean, badgeText?: string) => {
    const borderAccent = isHTF
      ? 'border-l-rose-600 border-rose-300 dark:border-rose-900/50 bg-rose-50/40 dark:bg-institutional-950'
      : 'border-l-slate-400 dark:border-l-white border-slate-300 dark:border-institutional-800 bg-slate-50/70 dark:bg-institutional-950';

    return (
      <div className={`p-2.5 rounded-lg border-l-4 border flex flex-col gap-1.5 ${borderAccent}`}>
        <div className="flex items-center justify-between gap-2">
          <span className={`font-extrabold text-xs font-mono uppercase flex items-center gap-1.5 ${
            isHTF ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-white'
          }`}>
            <span className={`w-2 h-2 rounded-full inline-block ${isHTF ? 'bg-rose-600' : 'bg-slate-400 dark:bg-white'}`} />
            {isHTF ? '🔴' : '⚪'} {tfData.timeframe}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {badgeText && (
              <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                {badgeText}
              </span>
            )}
            <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
              {tfData.points.length} pts • {tfData.span_pips}p
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1">
          {tfData.points.map((pt, idx) => {
            const key = `${tfData.timeframe}_${idx}`;
            const roleColor =
              pt.role === 'RESISTANCE'
                ? 'text-rose-600 dark:text-rose-400'
                : pt.role === 'SUPPORT'
                ? 'text-emerald-600 dark:text-emerald-400'
                : pt.role === 'EQ'
                ? 'text-amber-500'
                : pt.role === 'OB_ZONE'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-purple-600 dark:text-purple-400';

            return (
              <button
                key={idx}
                onClick={() => copyPrice(pt.price, key)}
                className="px-2 py-1 rounded bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800 hover:border-amber-500 flex items-center justify-between text-[11px] transition text-left"
                title="Click to copy exact price"
              >
                <span className={`font-bold truncate ${roleColor}`}>{pt.label}</span>
                <div className="flex items-center gap-2 shrink-0 ml-2 font-mono">
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {pt.price.toFixed(2)}
                  </span>
                  {copiedKey === key ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl p-3 flex flex-col gap-2.5 shadow-md">
      {/* Fresh Daily Date Strip */}
      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-400/15 border border-amber-500/40 text-xs">
        <div className="flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-300 font-mono">
          <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>{rangeData.date_label || 'Today Fresh Daily Ranges'}</span>
        </div>
        <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
          OANDA: <b>{rangeData.current_price?.toFixed(2)}</b>
        </span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-red-600 text-white font-extrabold shadow-sm shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm uppercase text-slate-900 dark:text-white">
              Daily Dynamic Ranges
            </h3>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono">
              Body Closes • Dynamic Levels Only
            </p>
          </div>
        </div>

        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-700 text-slate-600 dark:text-slate-300 transition"
            title="Refresh Daily Ranges"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-500' : ''}`} />
          </button>
        )}
      </div>

      {/* 1. 🔴 4H Macro Context (Always slightly wider) */}
      {renderTFPointsBlock(rangeData.h4_multi, true, 'HTF Macro')}

      {/* 2. 🔴 1H Separate Box (ONLY shown if 1H differs from 30M/15M/5M today) */}
      {rangeData.h1_multi && renderTFPointsBlock(rangeData.h1_multi, true, '1H Separate')}

      {/* 3. ⚪ Shared Daily Intraday Box (1H/30M/15M/5M OR 30M/15M/5M) */}
      {renderTFPointsBlock(
        rangeData.ltf_shared_multi,
        false,
        rangeData.shared_1h_with_ltf ? '1H + LTF Shared' : 'LTF Shared'
      )}

      {/* 4. ⚪ Conditional 5M Internal Box (ONLY shown when actively forming) */}
      {rangeData.m5_internal_multi &&
        renderTFPointsBlock(rangeData.m5_internal_multi, false, 'Internal Forming')}

      {/* 5. 🎯 Key Institutional Levels (HTF-Weighted Order Blocks, FVGs & Major S/R) */}
      {rangeData.key_points && rangeData.key_points.length > 0 && (
        <div className="p-2.5 rounded-lg border border-amber-500/35 bg-amber-50/40 dark:bg-institutional-950 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-xs font-mono uppercase text-amber-700 dark:text-amber-400">
              🎯 Key Levels (HTF OBs, FVGs & S/R)
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
              4H &gt; 1H &gt; 30M • {rangeData.key_points.length} Zones
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1">
            {rangeData.key_points.map((kp, idx) => {
              const key = `kp_${idx}`;
              const isSupply = kp.kind.includes('SUPPLY') || kp.kind === 'MAJOR_RESISTANCE';
              const isDemand = kp.kind.includes('DEMAND') || kp.kind === 'MAJOR_SUPPORT';
              const isZone = kp.kind.includes('OB') || kp.kind.includes('FVG');
              const distText = `${kp.distance_pips >= 0 ? '+' : ''}${kp.distance_pips.toFixed(0)}p`;

              return (
                <button
                  key={idx}
                  onClick={() => copyPrice(kp.price, key)}
                  className="px-2 py-1 rounded bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-800 hover:border-amber-500 flex items-center justify-between text-[11px] transition text-left"
                  title="Click to copy key level"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`px-1 py-0.2 rounded text-[9px] font-mono font-extrabold shrink-0 ${
                      isSupply
                        ? 'bg-rose-600/15 text-rose-600 dark:text-rose-400'
                        : isDemand
                        ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-cyan-600/15 text-cyan-600 dark:text-cyan-400'
                    }`}>
                      {kp.timeframe}
                    </span>
                    <span className="font-bold truncate text-slate-800 dark:text-slate-200">
                      {kp.label}
                    </span>
                    <span className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      ({kp.status}{!isZone && kp.touches > 1 ? ` ${kp.touches}x` : ''})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2 font-mono">
                    <span className="text-[9.5px] text-slate-500 dark:text-slate-400">{distText}</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {isZone ? `${kp.zone_low.toFixed(2)}–${kp.zone_high.toFixed(2)}` : kp.price.toFixed(2)}
                    </span>
                    {copiedKey === key ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
