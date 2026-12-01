import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, Calendar, ChevronDown, ChevronUp } from 'lucide-react';

export interface NewsEventItem {
  id: string;
  title: string;
  currency: string;
  impact: string; // "HIGH", "MEDIUM", "LOW"
  forecast: string;
  previous: string;
  actual: string;
  date_str: string;
  time_est: string;
  time_pkt: string;
  is_active_lockout: boolean;
  lockout_window: string;
  minutes_until: number;
  is_today: boolean;
}

interface NewsShieldProps {
  isLockout: boolean;
  folderColor?: string; // "RED", "ORANGE", "GREEN"
  lockoutReason: string;
  nextEvent?: {
    title: string;
    time_pkt: string;
    minutes_until: number;
    impact: string;
    lockout_window?: string;
  } | null;
  currentTimePkt: string;
  todayEvents?: NewsEventItem[];
  upcomingEvents?: NewsEventItem[];
}

function formatCountdown(mins: number): string {
  if (mins <= 0) return 'LIVE NOW';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export const NewsShieldBanner: React.FC<NewsShieldProps> = ({
  isLockout,
  folderColor = 'GREEN',
  lockoutReason,
  nextEvent,
  todayEvents = [],
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const isOrange = isLockout && folderColor === 'ORANGE';

  const redOrangeTodayCount = todayEvents.filter((e) => e.impact === 'HIGH' || e.impact === 'MEDIUM').length;

  return (
    <div className="w-full flex flex-col gap-1.5">
      {/* Main Banner Bar */}
      <div
        className={`w-full px-2.5 sm:px-4 py-2 rounded-xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-2 transition-all shadow-md ${
          isLockout
            ? isOrange
              ? 'bg-amber-600 text-white border-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.45)] animate-pulse'
              : 'bg-rose-600 text-white border-rose-300 shadow-[0_0_20px_rgba(225,29,72,0.45)] animate-pulse'
            : 'bg-white dark:bg-institutional-900 border-slate-300 dark:border-institutional-750 text-slate-900 dark:text-white'
        }`}
      >
        {/* Status Badge */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {isLockout ? (
            <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg bg-black text-white font-extrabold text-[11px] sm:text-xs uppercase tracking-wider shadow shrink-0">
              <ShieldAlert className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isOrange ? 'text-amber-400' : 'text-rose-400'}`} />
              <span>NEWS TIME • NO TRADING {isOrange ? '🟠' : '🔴'}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg bg-emerald-600 text-white font-extrabold text-[11px] sm:text-xs uppercase tracking-wider shadow shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>NEWS CLEAR • OK TO TRADE 🟢</span>
            </div>
          )}
          <span className="text-[11px] sm:text-sm font-bold leading-snug">
            {isLockout
              ? lockoutReason
              : 'No Red or Orange USD news window active. Normal trading allowed.'}
          </span>
        </div>

        {/* Next Red/Orange USD Event Countdown & Drawer Toggle */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs w-full md:w-auto shrink-0">
          {nextEvent && (
            <div
              className={`flex flex-wrap items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border ${
                isLockout
                  ? 'bg-black/30 border-white/30 text-white'
                  : 'bg-slate-100 dark:bg-institutional-850 border-slate-300 dark:border-institutional-700'
              }`}
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  nextEvent.impact === 'HIGH' ? 'text-rose-500' : 'text-amber-500'
                }`}
              />
              <span className="font-bold">
                Next {nextEvent.impact === 'HIGH' ? '🔴 Red' : '🟠 Orange'} USD:
              </span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400">
                {nextEvent.title}
              </span>
              <span className="font-mono font-bold opacity-85">
                ({nextEvent.time_pkt} • {formatCountdown(nextEvent.minutes_until)})
              </span>
            </div>
          )}

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-institutional-800 dark:hover:bg-institutional-750 text-slate-800 dark:text-white border border-slate-300 dark:border-institutional-650 text-[11px] sm:text-xs font-bold transition shadow-sm"
          >
            <Calendar className="w-3.5 h-3.5 text-amber-500" />
            <span>
              USD Today ({redOrangeTodayCount} Red/Orange • {todayEvents.length} Total)
            </span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Forex Factory Schedule Drawer */}
      {isExpanded && (
        <div className="w-full p-3 rounded-xl bg-white dark:bg-institutional-900 border border-slate-300 dark:border-institutional-750 shadow-xl flex flex-col gap-2 max-h-60 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-1.5">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              Forex Factory USD Schedule (Live Auto-Lockout)
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
              🔴 Red & 🟠 Orange = NEWS TIME (NO TRADING -30m/+15m) • ⚪ Low = Safe
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            {todayEvents.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
                No USD economic news scheduled for today.
              </div>
            ) : (
              todayEvents.map((evt) => (
                <div
                  key={evt.id}
                  className={`p-2 rounded-lg border flex items-center justify-between text-xs transition ${
                    evt.impact === 'HIGH'
                      ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-500/40'
                      : evt.impact === 'MEDIUM'
                      ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-500/40'
                      : 'bg-slate-50 dark:bg-institutional-950 border-slate-200 dark:border-institutional-800 opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-extrabold ${
                        evt.impact === 'HIGH'
                          ? 'bg-rose-600 text-white'
                          : evt.impact === 'MEDIUM'
                          ? 'bg-amber-500 text-black'
                          : 'bg-slate-200 dark:bg-institutional-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {evt.impact === 'HIGH' ? '🔴 RED (NO TRADE)' : evt.impact === 'MEDIUM' ? '🟠 ORANGE (NO TRADE)' : '⚪ LOW'}
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{evt.title}</span>
                    {evt.is_active_lockout && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono text-[9.5px] font-extrabold animate-pulse">
                        ACTIVE WINDOW
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono font-bold text-[11px] text-slate-700 dark:text-slate-300">
                    <span>{evt.time_pkt} ({evt.time_est})</span>
                    {(evt.impact === 'HIGH' || evt.impact === 'MEDIUM') && (
                      <span className="text-amber-600 dark:text-amber-400">
                        Lock: {evt.lockout_window}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
