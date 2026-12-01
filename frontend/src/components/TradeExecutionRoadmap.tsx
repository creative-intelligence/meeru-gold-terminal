import React, { useState } from 'react';
import {
  ShieldCheck,
  Copy,
  Check,
  TrendingDown,
  TrendingUp,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Target,
  Activity
} from 'lucide-react';

export interface RuleCheckItem {
  rule: string;
  passed: boolean;
  detail: string;
}

export interface DynamicTradeSetup {
  has_trade?: boolean;
  is_active: boolean;
  status?: string;
  direction: 'SELL' | 'BUY';
  setup_name: string;
  trade_mode: string;
  mode_label: string;
  entry: number;
  stop_loss: number;
  risk_pips: number;
  be_trigger: number;
  be_pips: number;
  tp1: number;
  tp1_pips: number;
  tp2: number;
  tp2_pips: number;
  rr_ratio: string;
  recommended_lot: number;
  is_reload: boolean;
  waiting_reason?: string;
  watch_zone?: string;
  required_confirmation?: string;
  rule_checks?: RuleCheckItem[];
  confluences?: string[];
  grade?: string | null;
  grade_notes?: string[];
  trade_style?: string;
  blockers?: string[];
  session?: { name: string; in_kill_zone: boolean; best_window: boolean };
  discipline?: {
    allowed: boolean;
    reasons: string[];
    trades_today: number;
    wins_today: number;
    losses_today: number;
    consecutive_losses: number;
    daily_pnl_usd: number;
    completed_trades_total: number;
    beginner_mode: boolean;
    max_lot: number;
    cooldown_until: string | null;
    limits: { max_trades: number; max_wins: number; max_losses: number; cooldown_after_loss_min: number };
  };
  mtf_bias?: {
    h4?: { bias: string; tag?: string; reason: string };
    h1?: { bias: string; tag?: string; reason: string };
    m30?: { bias: string; tag?: string; reason: string };
    m15?: { bias: string; tag?: string; reason: string };
    m5?: { bias: string; tag?: string; reason: string };
  };
  action_guide: string;
  news_status: string;
  current_price: number;
}

interface RoadmapProps {
  setup?: DynamicTradeSetup | null;
  activeTrade?: any;
  currentPrice?: number;
  lastScanTime?: string;
  engineSource?: string;
  onRefresh?: () => void;
  isLoading?: boolean;
}

export const TradeExecutionRoadmap: React.FC<RoadmapProps> = ({
  setup,
  activeTrade,
  currentPrice,
  lastScanTime,
  engineSource,
  onRefresh,
  isLoading = false
}) => {
  const [copied, setCopied] = useState(false);

  if (!setup) {
    return (
      <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-center shadow-md">
        <RefreshCw className="w-5 h-5 text-amber-500 animate-spin" />
        <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Connecting to Live OANDA:XAUUSD Autonomous Scanner...
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Scanning live 4H, 1H, 30M, 15M & 5M market structure...
        </p>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="mt-1 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-black text-xs font-extrabold transition"
          >
            Retry Live Scan
          </button>
        )}
      </div>
    );
  }

  const livePx = setup.current_price || currentPrice || 0;
  const isTradeReady = Boolean(setup.has_trade ?? setup.is_active);
  const hasActivePosition = Boolean(activeTrade && activeTrade.status && activeTrade.status !== 'NO_ACTIVE_POSITION');
  const isSell = setup.direction === 'SELL';
  const biasItems = [
    { label: '4H', data: setup.mtf_bias?.h4 },
    { label: '1H', data: setup.mtf_bias?.h1 },
    { label: '30M', data: setup.mtf_bias?.m30 },
    { label: '15M', data: setup.mtf_bias?.m15 },
    { label: '5M', data: setup.mtf_bias?.m5 },
  ];

  const copyTradeParameters = () => {
    const text =
      `🎯 MEIRAJ TRADE PLAYBOOK: ${setup.setup_name}\n` +
      `• Live XAUUSD: ${livePx.toFixed(2)}\n` +
      `• Direction: ${setup.direction}\n` +
      `• Entry: ${setup.entry.toFixed(2)} USD\n` +
      `• Stop Loss: ${setup.stop_loss.toFixed(2)} USD (-${setup.risk_pips} pips)\n` +
      `• Break Even (+30p): ${setup.be_trigger.toFixed(2)} USD\n` +
      `• TP1 (50% Close): ${setup.tp1.toFixed(2)} USD (+${setup.tp1_pips} pips)\n` +
      `• TP2 (Final): ${setup.tp2.toFixed(2)} USD (+${setup.tp2_pips} pips)\n` +
      `• Lot: ${setup.recommended_lot} Micro Lot | R:R ${setup.rr_ratio}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 rounded-xl p-3 flex flex-col gap-2.5 shadow-md">
      {/* Live Non-Stop Auto-Scanner Top Strip */}
      <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono">
        <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold">
          <Activity className="w-3 h-3 animate-pulse" />
          <span>{engineSource === 'BROWSER_AUTONOMOUS_LIVE' ? 'BROWSER FALLBACK (server offline)' : 'SERVER LIVE • shared setups'}</span>
        </div>
        <span className="text-slate-600 dark:text-slate-300 font-semibold">
          {lastScanTime || 'Live Synced'}
        </span>
      </div>

      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-2">
        <div className="flex items-center gap-2">
          <div
            className={`p-1.5 rounded-lg font-extrabold shadow-sm shrink-0 ${
              !(isTradeReady || hasActivePosition)
                ? 'bg-amber-500 text-black'
                : (hasActivePosition ? activeTrade.direction === 'SELL' : isSell)
                ? 'bg-rose-600 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {!(isTradeReady || hasActivePosition) ? (
              <Clock className="w-4 h-4" />
            ) : (hasActivePosition ? activeTrade.direction === 'SELL' : isSell) ? (
              <TrendingDown className="w-4 h-4" />
            ) : (
              <TrendingUp className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-extrabold text-sm uppercase text-slate-900 dark:text-white">
                Live Trade Playbook
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-extrabold uppercase ${
                  isTradeReady || hasActivePosition
                    ? (hasActivePosition ? activeTrade.direction === 'SELL' : isSell)
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'bg-amber-400 text-black'
                }`}
              >
                {isTradeReady
                  ? `${setup.direction} CONFIRMED`
                  : hasActivePosition
                  ? `ACTIVE ${activeTrade.direction} • MANAGING`
                  : 'NO TRADE • WAITING'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              OANDA:XAUUSD: <b className="text-slate-900 dark:text-white">{livePx.toFixed(2)}</b> • {setup.direction} Bias Locked
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-700 text-slate-600 dark:text-slate-300 transition"
              title="Force Immediate Scan"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-500' : ''}`} />
            </button>
          )}

          {(isTradeReady || hasActivePosition) && (
            <button
              onClick={copyTradeParameters}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-black text-xs font-bold transition shadow-sm"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-Time 5-Timeframe Market Bias & MSS Strip (4H, 1H, 30M, 15M, 5M) */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 font-mono text-center">
        {biasItems.map((item) => {
          const b = item.data?.bias || 'WAIT';
          const tag = item.data?.tag || b;
          const isBull = b === 'BULLISH';
          const isBear = b === 'BEARISH';
          return (
            <div
              key={item.label}
              title={item.data?.reason || ''}
              className={`p-1 rounded-lg border flex flex-col items-center justify-center ${
                isBear
                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-600 dark:text-rose-400'
                  : isBull
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-institutional-950 border-slate-300 dark:border-institutional-800 text-slate-500'
              }`}
            >
              <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400">{item.label}</span>
              <span className="text-[9.5px] font-extrabold tracking-tight leading-tight">
                {tag.replace(' (MSS)', '⚡')}
              </span>
            </div>
          );
        })}
      </div>

      {/* Active Position Sync Banner (Keeps Playbook 100% Aligned with Bottom Position Dock) */}
      {hasActivePosition && (
        <div className={`p-2 rounded-lg border flex items-center justify-between text-xs ${
          activeTrade.direction === 'SELL'
            ? 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
            : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
        }`}>
          <div className="flex flex-col">
            <span className="font-extrabold uppercase text-[11px]">
              ⚡ Active Trade Open: {activeTrade.direction} @ {Number(activeTrade.entry_price || 0).toFixed(2)}
            </span>
            <span className="text-[10.5px] opacity-85 font-mono">
              SL: {Number(activeTrade.sl_price || 0).toFixed(2)} • TP1: {Number(activeTrade.tp1_price || 0).toFixed(2)} • TP2: {Number(activeTrade.tp2_price || 0).toFixed(2)}
            </span>
          </div>
          <span className="font-mono font-extrabold text-xs">
            {(activeTrade.floating_pips || 0) >= 0 ? '+' : ''}{Number(activeTrade.floating_pips || 0).toFixed(1)}p
          </span>
        </div>
      )}

      {/* =================================================================== */}
      {/* CASE 1: NO TRADE RIGHT NOW (HONEST WAITING STATE)                    */}
      {/* =================================================================== */}
      {!isTradeReady && (
        <>
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-institutional-950 border-l-4 border-l-amber-500 border border-amber-300 dark:border-amber-500/40 flex flex-col gap-1">
            <span className="font-extrabold text-xs uppercase text-amber-800 dark:text-amber-400">
              ⏳ No Confirmed Setup Yet (Strict Guard Active)
            </span>
            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
              {setup.waiting_reason}
            </p>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col gap-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white uppercase text-[11px]">
              <Target className="w-3.5 h-3.5 text-amber-500" />
              <span>Next Exact Trigger Zones (Automatic Scan)</span>
            </div>

            <div className="flex flex-col gap-1 text-[11px]">
              <div>
                <span className="font-bold text-slate-500 dark:text-slate-400">Edges Watched: </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {setup.watch_zone}
                </span>
              </div>
              <div>
                <span className="font-bold text-slate-500 dark:text-slate-400">Confirmation Needed: </span>
                <span className="font-semibold text-amber-700 dark:text-amber-300">
                  {setup.required_confirmation}
                </span>
              </div>
            </div>
          </div>

          {setup.rule_checks && setup.rule_checks.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[10.5px] font-mono font-bold uppercase text-slate-500 dark:text-slate-400">
                Real-Time MTF Conditions
              </span>
              {setup.rule_checks.map((rc, i) => (
                <div
                  key={i}
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-[11px] ${
                    rc.passed
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40'
                      : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {rc.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    )}
                    <span className="font-bold text-slate-800 dark:text-slate-200">{rc.rule}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400 text-right ml-2">
                    {rc.detail}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* CASE 2: VALID LIVE SETUP CONFIRMED (BUY OR SELL)                     */}
      {/* =================================================================== */}
      {isTradeReady && (
        <>
          <div className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-xs ${
            isSell
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}>
            <span className="font-bold">
              🎯 {setup.mode_label}
            </span>
            <span className="font-mono font-extrabold shrink-0 ml-2">
              R:R {setup.rr_ratio}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-institutional-950 border border-amber-300 dark:border-amber-500/40 flex flex-col">
              <span className="text-[10px] font-sans font-bold text-amber-700 dark:text-amber-400 uppercase">
                📍 Entry ({setup.direction})
              </span>
              <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                {setup.entry.toFixed(2)}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">
                Lot: {setup.recommended_lot} Micro
              </span>
            </div>

            <div className="p-2 rounded-lg bg-rose-50 dark:bg-institutional-950 border border-rose-300 dark:border-rose-500/40 flex flex-col">
              <span className="text-[10px] font-sans font-bold text-rose-700 dark:text-rose-400 uppercase">
                🛑 Stop Loss (SL)
              </span>
              <span className="text-sm sm:text-base font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                {setup.stop_loss.toFixed(2)}
              </span>
              <span className="text-[10px] text-rose-600 dark:text-rose-400 font-sans">
                Risk: {setup.risk_pips} pips
              </span>
            </div>

            <div className="p-2 rounded-lg bg-cyan-50 dark:bg-institutional-950 border border-cyan-300 dark:border-cyan-500/40 flex flex-col">
              <span className="text-[10px] font-sans font-bold text-cyan-700 dark:text-cyan-400 uppercase">
                🔒 BE Trigger (+30p)
              </span>
              <span className="text-base font-extrabold text-cyan-600 dark:text-cyan-300 mt-0.5">
                {setup.be_trigger.toFixed(2)}
              </span>
              <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-sans">
                SL ➔ {setup.entry.toFixed(2)}
              </span>
            </div>

            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-institutional-950 border border-emerald-300 dark:border-emerald-500/40 flex flex-col">
              <span className="text-[10px] font-sans font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                💰 TP1 (Half Close 50%)
              </span>
              <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {setup.tp1.toFixed(2)}
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-bold">
                +{setup.tp1_pips} pips
              </span>
            </div>

            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-institutional-950 border border-emerald-300 dark:border-emerald-500/40 flex flex-col sm:col-span-2">
              <span className="text-[10px] font-sans font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                🏁 TP2 (Final Target)
              </span>
              <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {setup.tp2.toFixed(2)}
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-bold">
                +{setup.tp2_pips} pips
              </span>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-institutional-950 border border-slate-200 dark:border-institutional-800 flex flex-col gap-1 text-[11px] text-slate-700 dark:text-slate-300">
            <span className="font-extrabold text-slate-900 dark:text-white uppercase text-[11px] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>Clear Execution Steps:</span>
            </span>
            <div><b>1. Entry:</b> Enter {setup.recommended_lot} lot {setup.direction} at {setup.entry.toFixed(2)} (SL: {setup.stop_loss.toFixed(2)}).</div>
            <div><b>2. Break Even:</b> Move SL to Entry once price reaches {setup.be_trigger.toFixed(2)} (+30 pips).</div>
            <div><b>3. TP1:</b> Close 50% at {setup.tp1.toFixed(2)} to secure profit.</div>
            <div><b>4. TP2:</b> Trail remaining 50% to final target {setup.tp2.toFixed(2)}.</div>
          </div>
        </>
      )}
    </div>
  );
};
