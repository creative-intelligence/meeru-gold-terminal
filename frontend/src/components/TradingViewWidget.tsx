import React, { useEffect, useRef, useState } from 'react';
import { Activity, Clock } from 'lucide-react';

interface TradingViewWidgetProps {
  symbol?: string;
  interval?: string;
  theme?: 'dark' | 'light';
}

declare global {
  interface Window {
    TradingView: any;
  }
}

export const TradingViewWidget: React.FC<TradingViewWidgetProps> = ({
  symbol: initialSymbol = 'OANDA:XAUUSD',
  interval: initialInterval = '5',
  theme = 'dark'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const containerId = 'tradingview_meeru_clean_chart_v3';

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
    { label: 'OANDA (Default)', value: 'OANDA:XAUUSD' },
    { label: 'FX:XAUUSD (Fast Ticks)', value: 'FX:XAUUSD' },
    { label: 'Capital.com', value: 'CAPITALCOM:GOLD' },
    { label: 'TVC Spot Gold', value: 'TVC:GOLD' },
  ];

  useEffect(() => {
    let tvWidget: any = null;

    const initWidget = () => {
      if (window.TradingView && containerRef.current) {
        containerRef.current.innerHTML = '';
        const isDark = theme === 'dark';

        tvWidget = new window.TradingView.widget({
          autosize: true,
          symbol: activeSymbol,
          interval: activeInterval,
          timezone: 'Asia/Karachi',
          theme: theme,
          style: '1',
          locale: 'en',
          enable_publishing: false,
          allow_symbol_change: true,
          container_id: containerId,
          hide_side_toolbar: false, // Ensures TradingView's drawing toolbar is 100% visible
          toolbar_bg: isDark ? '#0c0f17' : '#ffffff',
          studies: [], // Explicitly clean: No clutter
          disabled_features: [
            'create_volume_indicator_by_default'
          ],
          enabled_features: [
            'side_toolbar_in_fullscreen_mode',
            'header_in_fullscreen_mode',
            'items_favoriting'
          ],
          overrides: {
            'paneProperties.background': isDark ? '#0c0f17' : '#ffffff',
            'paneProperties.vertGridProperties.color': isDark ? '#171e2e' : '#f1f5f9',
            'paneProperties.horzGridProperties.color': isDark ? '#171e2e' : '#f1f5f9',
            'mainSeriesProperties.candleStyle.upColor': '#10b981',
            'mainSeriesProperties.candleStyle.downColor': '#ef4444',
            'mainSeriesProperties.candleStyle.wickUpColor': '#10b981',
            'mainSeriesProperties.candleStyle.wickDownColor': '#ef4444',
          }
        });
      }
    };

    if (window.TradingView) {
      initWidget();
    } else {
      const script = document.createElement('script');
      script.src = 'https://s3.tradingview.com/tv.js';
      script.async = true;
      script.onload = initWidget;
      document.head.appendChild(script);
    }
  }, [activeSymbol, activeInterval, theme]);

  return (
    <div className="w-full h-full relative rounded-xl overflow-hidden border border-slate-300 dark:border-institutional-750 bg-white dark:bg-institutional-900 shadow-md transition-colors flex-1 min-h-0 flex flex-col">
      {/* Quick Chart Control Bar (Timeframe & Live Feed Switcher) */}
      <div className="shrink-0 h-9 px-2.5 bg-slate-100 dark:bg-institutional-950 border-b border-slate-200 dark:border-institutional-800 flex items-center justify-between gap-2 text-xs z-10">
        {/* Symbol Feed Dropdown */}
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-emerald-500 animate-pulse shrink-0" />
          <select
            value={activeSymbol}
            onChange={(e) => setActiveSymbol(e.target.value)}
            className="bg-white dark:bg-institutional-850 border border-slate-300 dark:border-institutional-750 rounded px-2 py-0.5 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
          >
            {symbols.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[9.5px] font-mono font-extrabold">
            LIVE TICK STREAM
          </span>
        </div>

        {/* Timeframe Quick Switcher */}
        <div className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-slate-400 shrink-0 hidden sm:block" />
          <div className="flex items-center bg-white dark:bg-institutional-850 rounded border border-slate-200 dark:border-institutional-800 p-0.5">
            {timeframes.map((tf) => (
              <button
                key={tf.value}
                onClick={() => setActiveInterval(tf.value)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-bold transition-all ${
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

      {/* Pure Native TradingView Chart Container with full left drawing toolbar */}
      <div id={containerId} ref={containerRef} className="w-full h-full flex-1" />
    </div>
  );
};
