import React, { useEffect, useRef, useState } from 'react';
import { Activity, Clock, ExternalLink } from 'lucide-react';

interface TradingViewWidgetProps {
  symbol?: string;
  interval?: string;
  theme?: 'dark' | 'light';
}

export const TradingViewWidget: React.FC<TradingViewWidgetProps> = ({
  symbol: initialSymbol = 'OANDA:XAUUSD',
  interval: initialInterval = '5',
  theme = 'dark'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeInterval, setActiveInterval] = useState<string>(initialInterval);
  const [activeSymbol, setActiveSymbol] = useState<string>(initialSymbol);

  const timeframes = [
    { label: '1m', value: '1' },
    { label: '5m', value: '5' },
    { label: '15m', value: '15' },
    { label: '1h', value: '60' },
    { label: '4h', value: '240' },
    { label: '1D', value: 'D' },
  ];

  const symbols = [
    { label: 'OANDA:XAUUSD (Default)', value: 'OANDA:XAUUSD' },
    { label: 'FX:XAUUSD (Spot)', value: 'FX:XAUUSD' },
    { label: 'CAPITALCOM:GOLD', value: 'CAPITALCOM:GOLD' },
    { label: 'TVC:GOLD', value: 'TVC:GOLD' },
  ];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget';
    widgetDiv.style.height = '100%';
    widgetDiv.style.width = '100%';
    container.appendChild(widgetDiv);

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: activeSymbol,
      interval: activeInterval,
      timezone: 'Asia/Karachi',
      theme,
      style: '1',
      locale: 'en',
      allow_symbol_change: true,
      hide_side_toolbar: false,
      hide_top_toolbar: false,
      calendar: false,
      hide_volume: true,
      support_host: 'https://www.tradingview.com',
    });
    container.appendChild(script);

    return () => {
      container.innerHTML = '';
    };
  }, [activeSymbol, activeInterval, theme]);

  return (
    <div className="w-full h-full relative rounded-xl overflow-hidden border border-slate-300 dark:border-institutional-750 bg-white dark:bg-institutional-900 shadow-md transition-colors flex-1 min-h-0 flex flex-col">
      {/* Quick Chart Control Bar (Direct Native TradingView Advanced Chart Embed) */}
      <div className="shrink-0 min-h-9 py-1 px-2 sm:px-2.5 bg-slate-100 dark:bg-institutional-950 border-b border-slate-200 dark:border-institutional-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs z-10">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="w-3.5 h-3.5 text-emerald-500 animate-pulse shrink-0" />
          <select
            value={activeSymbol}
            onChange={(e) => setActiveSymbol(e.target.value)}
            className="max-w-[140px] sm:max-w-none truncate bg-white dark:bg-institutional-850 border border-slate-300 dark:border-institutional-750 rounded px-1.5 sm:px-2 py-0.5 text-[10.5px] sm:text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
          >
            {symbols.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[9.5px] font-mono font-extrabold">
            TRADINGVIEW LIVE
          </span>
          <a
            href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(activeSymbol)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 hover:bg-slate-300 dark:bg-institutional-800 dark:hover:bg-institutional-750 text-slate-700 dark:text-slate-300 text-[10px] font-bold transition"
            title="Open full TradingView session in new tab"
          >
            <span>Open TV</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Clock className="w-3 h-3 text-slate-400 shrink-0 hidden sm:block" />
          <div className="flex items-center bg-white dark:bg-institutional-850 rounded border border-slate-200 dark:border-institutional-800 p-0.5">
            {timeframes.map((tf) => (
              <button
                key={tf.value}
                onClick={() => setActiveInterval(tf.value)}
                className={`px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[10.5px] font-mono font-bold transition-all ${
                  activeInterval === tf.value
                    ? 'bg-amber-400 text-black shadow-sm font-extrabold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Native TradingView Advanced Real-Time Chart Container */}
      <div
        ref={containerRef}
        className="tradingview-widget-container w-full h-full flex-1"
      />
    </div>
  );
};
