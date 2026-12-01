import React from 'react';
import { CheckCircle2, XCircle, Shield, Award } from 'lucide-react';

export interface GateItem {
  gate_number: number;
  gate_name: string;
  is_passed: boolean;
  summary: string;
  details: string;
}

interface SevenGateProps {
  gates: GateItem[];
  allPassed: boolean;
  passedCount: number;
}

export const SevenGateChecklist: React.FC<SevenGateProps> = ({
  gates,
  allPassed,
  passedCount
}) => {
  return (
    <div className="bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-700 rounded-xl p-4 shadow-md dark:shadow-xl flex flex-col gap-3 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-institutional-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-gold-500 dark:text-gold-400" />
          <h3 className="font-bold text-sm tracking-wide text-slate-900 dark:text-slate-100 uppercase">
            7-Gate Pre-Trade Verification
          </h3>
        </div>
        <div className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${
          allPassed 
            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/40' 
            : 'bg-slate-100 dark:bg-institutional-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-institutional-700'
        }`}>
          {passedCount} / 7 PASSED
        </div>
      </div>

      {/* Gates List */}
      <div className="flex flex-col gap-2">
        {gates.map((g) => (
          <div
            key={g.gate_number}
            className={`p-2.5 rounded-lg border flex items-start justify-between gap-3 transition-colors ${
              g.is_passed
                ? 'bg-emerald-50/50 dark:bg-institutional-850/60 border-emerald-300 dark:border-emerald-500/30'
                : 'bg-red-50/40 dark:bg-institutional-850/30 border-red-200 dark:border-red-500/20'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">
                {g.is_passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                )}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Gate {g.gate_number}: {g.gate_name}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                  {g.details}
                </span>
              </div>
            </div>

            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded shrink-0 ${
              g.is_passed
                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                : 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-800'
            }`}>
              {g.summary}
            </span>
          </div>
        ))}
      </div>

      {/* Verification Banner */}
      <div className={`mt-1 p-2.5 rounded-lg text-center text-xs font-bold uppercase tracking-wider border ${
        allPassed
          ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-400 dark:border-emerald-500 text-emerald-900 dark:text-emerald-300 shadow-sm dark:shadow-[0_0_15px_rgba(16,185,129,0.2)]'
          : 'bg-slate-100 dark:bg-institutional-800/80 border-slate-200 dark:border-institutional-700 text-slate-600 dark:text-slate-400'
      }`}>
        {allPassed ? (
          <div className="flex items-center justify-center gap-2">
            <Award className="w-4 h-4 text-gold-500 dark:text-gold-400" />
            <span>ALL 7 GATES VALIDATED • A+ INSTITUTIONAL SIGNAL ACTIVE</span>
          </div>
        ) : (
          <span>FILTER LOCKED: ZERO BLIND TRADES • WAITING FOR 7/7 CONFLUENCE</span>
        )}
      </div>
    </div>
  );
};
