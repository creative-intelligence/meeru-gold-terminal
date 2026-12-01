import React, { useState, useEffect, useRef } from 'react';
import { TradingViewWidget } from './components/TradingViewWidget';
import { NewsShieldBanner } from './components/NewsShieldBanner';
import { MacroHTFMatrix } from './components/MacroHTFMatrix';
import { MTFRangeCard } from './components/MTFRangeCard';
import { ActiveTradeTracker } from './components/ActiveTradeTracker';
import { MeirajRulebookModal } from './components/MeirajRulebookModal';
import { TradeExecutionRoadmap } from './components/TradeExecutionRoadmap';
import { runAutonomousCycle, ACCESS_KEY_STORAGE } from './services/autonomousMeirajEngine';
import { Shield, BookOpen, Radio, Sparkles, RefreshCw, Sun, Moon, Clock, Activity, ShieldCheck } from 'lucide-react';

export const App: React.FC = () => {
  const [isRulebookOpen, setIsRulebookOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'roadmap' | 'ranges' | 'matrix'>('roadmap');
  
  // Theme state: dark / light
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('meiraj_theme');
    return (saved === 'light' || saved === 'dark') ? saved : 'dark';
  });

  useEffect(() => {
    localStorage.setItem('meiraj_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  }, [theme]);

  // Ultra-Fast Live Institutional Clock (Ticking without a single second delay!)
  const [liveClock, setLiveClock] = useState({
    pktTime: '',
    estTime: '',
    ms: '000',
    candleCountdown: '05:00',
    dateStr: ''
  });

  useEffect(() => {
    const updatePrecisionClock = () => {
      const now = new Date();
      
      // Pakistan Standard Time (PKT = UTC + 5 hours)
      const pktOffsetMs = 5 * 60 * 60 * 1000;
      const utcTimeMs = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
      const pktDate = new Date(utcTimeMs + pktOffsetMs);
      
      const pktHours = String(pktDate.getHours()).padStart(2, '0');
      const pktMinutes = String(pktDate.getMinutes()).padStart(2, '0');
      const pktSeconds = String(pktDate.getSeconds()).padStart(2, '0');
      const pktMs = String(pktDate.getMilliseconds()).padStart(3, '0');

      // US Eastern Time (EST = UTC - 5 hours)
      const estOffsetMs = -5 * 60 * 60 * 1000;
      const estDate = new Date(utcTimeMs + estOffsetMs);
      const estHours = String(estDate.getHours()).padStart(2, '0');
      const estMinutes = String(estDate.getMinutes()).padStart(2, '0');
      const estSeconds = String(estDate.getSeconds()).padStart(2, '0');

      // 5-Minute Candle Timer (Counts down to zero: 04:59 -> 00:00)
      const secondsInto5m = (now.getMinutes() % 5) * 60 + now.getSeconds();
      const remainingSec = 300 - secondsInto5m;
      const m5Min = String(Math.floor(remainingSec / 60)).padStart(2, '0');
      const m5Sec = String(remainingSec % 60).padStart(2, '0');

      setLiveClock({
        pktTime: `${pktHours}:${pktMinutes}:${pktSeconds}`,
        estTime: `${estHours}:${estMinutes}:${estSeconds}`,
        ms: pktMs,
        candleCountdown: `${m5Min}:${m5Sec}`,
        dateStr: pktDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      });
    };

    updatePrecisionClock();
    // 50ms interval for ultra-smooth live ticks without 1 millisecond lag
    const clockInterval = setInterval(updatePrecisionClock, 50);
    return () => clearInterval(clockInterval);
  }, []);
  
  // Real-time autonomous state (Zero static stale defaults)
  const [newsData, setNewsData] = useState<any>({
    is_lockout_active: false,
    current_time_pkt: 'Syncing...',
    lockout_reason: '',
    next_high_impact_event: null
  });

  const [htfData, setHtfData] = useState<any>({
    previous_month_high: 0,
    previous_month_low: 0,
    monthly_equilibrium: 0,
    monthly_bias: 'SYNCING',
    previous_week_high: 0,
    previous_week_low: 0,
    weekly_equilibrium: 0,
    weekly_bias: 'SYNCING',
    previous_day_high: 0,
    previous_day_low: 0,
    daily_equilibrium: 0,
    daily_bias: 'SYNCING',
    h4_trend: 'SYNCING',
    massive_move_forecast: 'Connecting to live OANDA:XAUUSD multi-timeframe feed...'
  });

  const [activeTrade, setActiveTrade] = useState<any>({
    status: 'NO_ACTIVE_POSITION'
  });

  const [dynamicSetup, setDynamicSetup] = useState<any>(null);
  const [rangesData, setRangesData] = useState<any>(null);
  const [lastScanTime, setLastScanTime] = useState<string>('');
  const [engineSource, setEngineSource] = useState<string>('AUTONOMOUS');

  const inFlightRef = useRef(false);

  // Fully Autonomous Live Cycle (1s sub-second sync matching live TradingView stream)
  const fetchData = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setIsLoading(true);
      const snap = await runAutonomousCycle();
      if (snap.news) setNewsData(snap.news);
      if (snap.scanner?.setup) setDynamicSetup(snap.scanner.setup);
      if (snap.ranges) setRangesData(snap.ranges);
      if (snap.htf) setHtfData(snap.htf);
      if (snap.active_trade) setActiveTrade(snap.active_trade);
      if (snap.timestamp_pkt) setLastScanTime(snap.timestamp_pkt);
      setEngineSource(snap.source);
    } catch (e) {
      // retry next cycle
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000); // Live 2s cycle synced with TradingView ticks
    return () => clearInterval(interval);
  }, []);

  // Members-only access: the server answers 401 until a valid access key is entered.
  const [authRequired, setAuthRequired] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [keyError, setKeyError] = useState('');
  useEffect(() => {
    const onAuth = () => setAuthRequired(true);
    window.addEventListener('meiraj-auth-required', onAuth);
    return () => window.removeEventListener('meiraj-auth-required', onAuth);
  }, []);
  const submitKey = async () => {
    setKeyError('');
    try {
      const r = await fetch('/api/auth/check', { headers: { 'X-Access-Key': keyInput.trim() } });
      const j = await r.json();
      if (j.valid) {
        localStorage.setItem(ACCESS_KEY_STORAGE, keyInput.trim());
        window.location.reload();
      } else {
        setKeyError('Invalid or expired access key.');
      }
    } catch {
      setKeyError('Server unreachable. Try again in a moment.');
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden lg:h-screen lg:overflow-hidden bg-slate-100 dark:bg-institutional-950 flex flex-col text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      {authRequired && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-amber-500/40 bg-white dark:bg-institutional-900 p-5 flex flex-col gap-3">
            <h2 className="font-extrabold text-base text-slate-900 dark:text-white">Members access</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">Enter the access key you received from the community admin.</p>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitKey(); }}
              placeholder="mk_..."
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-institutional-700 bg-transparent text-sm font-mono"
            />
            {keyError && <span className="text-xs text-rose-500 font-semibold">{keyError}</span>}
            <button onClick={submitKey} className="px-3 py-2 rounded-lg bg-amber-500 text-black font-bold text-sm">Unlock</button>
            <p className="text-[10px] text-slate-500">Educational purposes only — not financial advice.</p>
          </div>
        </div>
      )}

      {/* Top-Most Continuous Headline Disclaimer Ticker (Desktop & Mobile) */}
      <div className="shrink-0 w-full overflow-hidden border-b border-amber-300 dark:border-amber-500/40 bg-amber-100 dark:bg-amber-950/80 py-1.5 text-[11px] sm:text-xs font-extrabold tracking-wide text-amber-950 dark:text-amber-200 z-50">
        <div className="animate-disclaimer-ticker whitespace-nowrap">
          <span className="px-6">
            ⚠️ EDUCATIONAL PURPOSES ONLY — NOT FINANCIAL ADVICE • Trade setups are for learning only; trading gold (XAUUSD) carries high risk and you can lose money. Always manage your own risk.
          </span>
          <span className="px-6" aria-hidden="true">
            ⚠️ EDUCATIONAL PURPOSES ONLY — NOT FINANCIAL ADVICE • Trade setups are for learning only; trading gold (XAUUSD) carries high risk and you can lose money. Always manage your own risk.
          </span>
        </div>
      </div>

      {/* Top Cockpit Header (Responsive Height) */}
      <header className="min-h-12 py-1.5 sm:py-0 sm:h-12 shrink-0 border-b border-slate-200 dark:border-institutional-800 bg-white/95 dark:bg-institutional-900/95 backdrop-blur px-2.5 sm:px-3 flex items-center justify-between gap-2 z-40 transition-colors">
        {/* Brand & Identity */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="p-1 sm:p-1.5 rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 text-black font-extrabold shadow-[0_0_12px_rgba(245,158,11,0.3)] shrink-0">
            <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="font-extrabold text-xs sm:text-sm md:text-base tracking-wider uppercase text-slate-900 dark:text-slate-100 truncate">
                MEERU GOLD TERMINAL
              </h1>
              <span className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-gold-500/20 text-gold-600 dark:text-gold-400 border border-gold-500/30 font-bold shrink-0">
                M-IGOS v2.0
              </span>
            </div>
          </div>
        </div>

        {/* Live Zero-Latency Institutional Clock Bar */}
        <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-institutional-850 border border-slate-300 dark:border-institutional-750 shadow-inner">
          {/* Pakistan Time + Sub-second ms */}
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
            <span className="font-bold text-slate-800 dark:text-slate-100 text-xs sm:text-sm">
              {liveClock.pktTime}
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              .{liveClock.ms}
            </span>
            <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
              PKT
            </span>
          </div>

          <div className="h-3.5 w-[1px] bg-slate-300 dark:bg-institutional-700" />

          {/* 5m Candle Countdown */}
          <div className="flex items-center gap-1 text-[11px] font-mono" title="5m Candle Close Countdown">
            <Activity className="w-3 h-3 text-gold-500" />
            <span className="text-slate-500 dark:text-slate-400">M5:</span>
            <span className="font-bold text-gold-600 dark:text-gold-400">{liveClock.candleCountdown}</span>
          </div>

          <div className="h-3.5 w-[1px] bg-slate-300 dark:bg-institutional-700" />

          {/* US Session (EST) Clock */}
          <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <Clock className="w-3 h-3" />
            <span className="text-slate-700 dark:text-slate-300 font-semibold">{liveClock.estTime}</span>
            <span className="text-[9px]">EST</span>
          </div>
        </div>

        {/* Action Controls & Theme Toggle */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Light / Dark Mode Toggle Switch (Shows target mode: 'Light' in dark mode, 'Dark' in light mode) */}
          <button
            onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
            role="switch"
            aria-checked={theme === 'dark'}
            className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 rounded-full border text-[11px] sm:text-xs font-bold transition-all shadow-sm ${
              theme === 'dark'
                ? 'bg-institutional-800 border-institutional-600 text-amber-300 hover:bg-institutional-750'
                : 'bg-slate-200 border-slate-300 text-slate-800 hover:bg-slate-300'
            }`}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            <span className={`relative inline-flex h-3.5 w-6 sm:h-4 sm:w-7 shrink-0 items-center rounded-full transition-colors ${
              theme === 'dark' ? 'bg-amber-400' : 'bg-slate-600'
            }`}>
              <span className={`inline-block h-2.5 w-2.5 sm:h-3 sm:w-3 transform rounded-full bg-white shadow transition-transform ${
                theme === 'dark' ? 'translate-x-3 sm:translate-x-3.5' : 'translate-x-0.5'
              }`} />
            </span>
            {theme === 'dark' ? (
              <Sun className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-700" />
            )}
            <span className="font-mono text-[10px] sm:text-[11px] font-extrabold">
              {theme === 'dark' ? 'Light' : 'Dark'}
            </span>
          </button>

          <button
            onClick={() => setIsRulebookOpen(true)}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-750 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-semibold border border-slate-300 dark:border-institutional-700 transition"
          >
            <BookOpen className="w-3.5 h-3.5 text-gold-500 dark:text-gold-400" />
            <span className="hidden sm:inline text-[11px]">Rulebook</span>
          </button>

          <button
            onClick={fetchData}
            disabled={isLoading}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-750 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-institutional-700 transition"
            title="Refresh Analysis"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-gold-500' : ''}`} />
          </button>

          <div className="hidden xl:flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/80 text-[11px] font-mono font-semibold">
            <Radio className="w-3 h-3 animate-pulse text-emerald-500" />
            <span>XAUUSD</span>
          </div>
        </div>
      </header>

      {/* Mobile Compact Live Clock Strip */}
      <div className="flex md:hidden items-center justify-between px-2.5 py-1 bg-white/90 dark:bg-institutional-900/90 border-b border-slate-200 dark:border-institutional-800 text-[10.5px] font-mono shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
          <span className="font-bold text-slate-800 dark:text-slate-100">{liveClock.pktTime}</span>
          <span className="text-[9px] font-bold px-1 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">PKT</span>
        </div>
        <div className="flex items-center gap-1">
          <Activity className="w-3 h-3 text-gold-500" />
          <span className="text-slate-500 dark:text-slate-400">M5:</span>
          <span className="font-bold text-gold-600 dark:text-gold-400">{liveClock.candleCountdown}</span>
        </div>
        <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
          <Clock className="w-3 h-3" />
          <span className="text-slate-700 dark:text-slate-300 font-semibold">{liveClock.estTime}</span>
          <span className="text-[9px]">EST</span>
        </div>
      </div>

      {/* Economic News Shield Banner (Compact shrink-0) */}
      <div className="shrink-0 px-2 pt-1.5">
        <NewsShieldBanner
          isLockout={newsData.is_lockout_active}
          folderColor={newsData.folder_color}
          lockoutReason={newsData.lockout_reason}
          nextEvent={newsData.next_high_impact_event}
          currentTimePkt={`${liveClock.dateStr} • ${liveClock.pktTime} PKT`}
          todayEvents={newsData.today_events}
          upcomingEvents={newsData.upcoming_events}
        />
      </div>

      {/* Main Responsive Cockpit: Chart on top + Panels below on Mobile/Tablet; Split View on Desktop */}
      <main className="flex-1 lg:min-h-0 p-1.5 sm:p-2 gap-2 flex flex-col lg:flex-row lg:overflow-hidden">
        {/* TradingView Chart Area (Top on Mobile/Tablet, Left Side on Desktop) */}
        <div className="w-full lg:flex-1 lg:h-full min-w-0 flex flex-col gap-1.5 lg:overflow-hidden">
          <div className="w-full h-[360px] sm:h-[460px] md:h-[520px] lg:h-auto lg:flex-1 lg:min-h-0">
            <TradingViewWidget key={theme} symbol="OANDA:XAUUSD" interval="5" theme={theme} />
          </div>
          
          {/* Active Position Tracker (Compact Bottom Dock) */}
          <div className="shrink-0">
            <ActiveTradeTracker trade={activeTrade} />
          </div>
        </div>

        {/* Strategy Intelligence Panels (Below Chart on Mobile/Tablet, Right Column on Desktop) */}
        <div className="w-full lg:w-[420px] xl:w-[470px] lg:h-full flex flex-col shrink-0 lg:overflow-hidden bg-white dark:bg-institutional-900 rounded-xl border border-slate-300 dark:border-institutional-750 shadow-lg">
          {/* Tab Navigation Header (High Contrast) */}
          <div className="shrink-0 flex items-center border-b border-slate-200 dark:border-institutional-800 bg-slate-100 dark:bg-institutional-950 p-1.5 gap-1 sm:gap-1.5">
            <button
              onClick={() => setActiveTab('roadmap')}
              className={`flex-1 py-1.5 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                activeTab === 'roadmap'
                  ? 'bg-amber-400 text-black shadow font-extrabold ring-1 ring-amber-500'
                  : 'text-slate-700 dark:text-slate-200 hover:text-black dark:hover:text-white bg-white dark:bg-institutional-850 font-bold border border-slate-300 dark:border-institutional-750'
              }`}
            >
              <span>🎯 Trade Playbook</span>
            </button>

            <button
              onClick={() => setActiveTab('ranges')}
              className={`flex-1 py-1.5 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                activeTab === 'ranges'
                  ? 'bg-amber-400 text-black shadow font-extrabold ring-1 ring-amber-500'
                  : 'text-slate-700 dark:text-slate-200 hover:text-black dark:hover:text-white bg-white dark:bg-institutional-850 font-bold border border-slate-300 dark:border-institutional-750'
              }`}
            >
              <span>🔴 Ranges & S/R</span>
            </button>

            <button
              onClick={() => setActiveTab('matrix')}
              className={`flex-1 py-1.5 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                activeTab === 'matrix'
                  ? 'bg-amber-400 text-black shadow font-extrabold ring-1 ring-amber-500'
                  : 'text-slate-700 dark:text-slate-200 hover:text-black dark:hover:text-white bg-white dark:bg-institutional-850 font-bold border border-slate-300 dark:border-institutional-750'
              }`}
            >
              <span>🏛️ HTF Matrix</span>
            </button>
          </div>

          {/* Active Tab Content (Full natural flow on mobile/tablet, internal scroll on desktop) */}
          <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto p-2 flex flex-col gap-2">
            {activeTab === 'roadmap' && (
              <TradeExecutionRoadmap
                setup={dynamicSetup}
                activeTrade={activeTrade}
                currentPrice={dynamicSetup?.current_price}
                lastScanTime={lastScanTime}
                engineSource={engineSource}
                onRefresh={fetchData}
                isLoading={isLoading}
              />
            )}

            {activeTab === 'ranges' && (
              <MTFRangeCard
                rangeData={rangesData}
                onRefresh={fetchData}
                isLoading={isLoading}
              />
            )}

            {activeTab === 'matrix' && (
              <MacroHTFMatrix data={htfData} />
            )}
          </div>

          {/* Persistent Footer in Right Column: Autonomous Rule Status & Rulebook Access */}
          <div className="shrink-0 p-2 sm:p-2.5 border-t border-slate-200 dark:border-institutional-800 bg-slate-100 dark:bg-institutional-950 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="font-extrabold text-slate-900 dark:text-white text-xs">
                Autonomous Engine:
              </span>
              <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30 text-[11px]">
                {dynamicSetup?.rule_checks
                  ? `${dynamicSetup.rule_checks.filter((r: any) => r.passed).length}/${dynamicSetup.rule_checks.length} RULES LIVE`
                  : 'LIVE SYNCING'}
              </span>
            </div>
            <button
              onClick={() => setIsRulebookOpen(true)}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
            >
              <span>Meiraj Rulebook</span>
              <span>➔</span>
            </button>
          </div>
        </div>
      </main>

      {/* Interactive Rulebook Modal */}
      <MeirajRulebookModal
        isOpen={isRulebookOpen}
        onClose={() => setIsRulebookOpen(false)}
      />
    </div>
  );
};
