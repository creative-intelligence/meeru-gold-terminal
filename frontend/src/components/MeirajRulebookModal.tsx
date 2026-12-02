import React from 'react';
import { X, BookOpen, CheckCircle, ShieldAlert, Zap, ShieldCheck } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MeirajRulebookModal: React.FC<ModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-3xl max-h-[90vh] bg-white dark:bg-institutional-900 border border-slate-200 dark:border-institutional-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-institutional-800 bg-slate-50 dark:bg-institutional-850">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-gold-500 dark:text-gold-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wide">
              The Official Meiraj Institutional Gold Rulebook
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-institutional-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {/* THE 7-GATE DETERMINISTIC PRE-TRADE VERIFICATION SYSTEM */}
          <div className="p-4 rounded-xl bg-gold-500/10 border-2 border-gold-500/50 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-extrabold uppercase text-sm">
              <ShieldCheck className="w-5 h-5" />
              <span>The 7-Gate Pre-Trade Verification Engine (Active Under the Hood)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-xs">
              Every single signal and trade is autonomously filtered through all 7 gates before execution. Zero blind trades are permitted.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750">
                <b className="text-gold-600 dark:text-gold-400">Gate 1: Economic News Shield</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Both Red &amp; Orange USD news windows = Strict freeze (-30m to +15m, NO TRADING). Clear = Good to go.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750">
                <b className="text-gold-600 dark:text-gold-400">Gate 2: 4H MSS Authenticity</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">4H MSS is authentic. 1H CHoCH attempts are flagged as retail traps. Counter-trend trades blocked.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750">
                <b className="text-gold-600 dark:text-gold-400">Gate 3: Edge-to-Edge &amp; 5M Internal Range</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Sells at Range Top / Premium, Buys at Range Bottom / Discount (no mid-range chop). When no full 15M/30M/1H range exists, mark the <b>5M Internal Range</b> inside current price action and trade edge-to-edge.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750">
                <b className="text-gold-600 dark:text-gold-400">Gate 4: Liquidity Sweep &amp; 3rd-Tap Equal Highs/Lows</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Obvious BSL/SSL must be swept first. After 2 Equal Highs, the 3rd Equal High sweep triggers a strong dump (and after 2 Equal Lows, the 3rd Equal Low sweep triggers a strong pump).</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750">
                <b className="text-gold-600 dark:text-gold-400">Gate 5: OB &amp; FVG Hierarchy (HTF &gt; LTF)</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Unmitigated Order Blocks (OB) &amp; Fair Value Gaps (FVG). Larger Timeframe = Stronger Reliability (4H &gt; 1H &gt; 30M &gt; 15M).</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750">
                <b className="text-gold-600 dark:text-gold-400">Gate 6: Confirmation Candle</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Closed 5m candle. 50%+ wick = Sweep Reversal. 70%+ full body = Displacement Breakout.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 sm:col-span-2">
                <b className="text-gold-600 dark:text-gold-400">Gate 7: Sizing & +50 Pip Iron Break-Even Lock</b>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Fixed 0.01 micro lot (or 0.005 on reload/orange). Mandatory SL to BE at +50 pips gain. Bank 50% at TP1.</p>
              </div>
            </div>
          </div>
          {/* Rule 1 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <ShieldAlert className="w-4 h-4" />
              <span>Rule 1: Economic News Firewall &amp; Post-News Protocol</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Always check Forex Factory first. Never enter 15–30 min before or during Red/Orange USD news (CPI, NFP, FOMC, ISM, JOLTS). If already in a trade in profit before news, book 20–30% and move SL to Break-Even. To trade news: wait for the release, let the news spike sweep Equal Highs/Lows into a 4H/1H OB or S/R, and enter only after a closed 5m confirmation candle aligned with HTF bias.
            </p>
          </div>

          {/* Rule 2 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <Zap className="w-4 h-4" />
              <span>Rule 2: HTF Macro Structure & Bias (Monthly • Weekly • Daily • 4H)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              The 4H macro trend is supreme. If 4H is Bearish (lower high progression), Long trades are strictly forbidden near resistance ceilings. Longs are only permitted at deep discount liquidity floors after verified sweeps. Previous Month High (PMH) and Previous Week High (PWH) define institutional expansion targets.
            </p>
          </div>

          {/* Rule 3 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Rule 3: Dealing Ranges & The Anti-Mid-Range Rule</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Market structure is divided into Premium (top 30%), Equilibrium (middle 40%), and Discount (bottom 30%). Never trade inside the middle 40% equilibrium zone! Chasing trades in the middle accounts for over 60% of retail losses.
            </p>
          </div>

          {/* Rule 4 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Rule 4: Liquidity Sweeps (BSL & SSL Engine)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Institutions cannot enter without retail stop liquidity. Obvious retail equal highs (BSL) or equal lows (SSL) must be swept first. Entering before a liquidity sweep guarantees getting caught in the stop hunt.
            </p>
          </div>

          {/* Rule 5 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Rule 5: Confirmation Candle Verdict (Sweep & U-Turn vs Breakout)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Candle closes reveal institutional intent. A rejection wick of 50%+ with an opposite-color close confirms a Liquidity Sweep & U-Turn (reversal). A 70%+ full-bodied displacement close confirms a Range Breakout. Never enter before the 5m candle closes!
            </p>
          </div>

          {/* Rule 6 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Rule 6: The +50 Pip Iron Break-Even Lock</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              The instant any trade reaches +50 pips in profit, the Stop Loss MUST be shifted to Break-Even with zero delay. Never let a +50 pip winner turn into a loss! At TP1, bank 50% partial cash and let the runner aim for TP2.
            </p>
          </div>

          {/* Rule 7 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <ShieldAlert className="w-4 h-4 text-emerald-500" />
              <span>Rule 7: 4H MSS Authenticity Anchor (Never Trust 1H CHoCH Alone)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Gold macro order flow is governed by the 4H timeframe. When 4H structure is Bearish, an intraday 1H CHoCH is frequently an internal liquidity trap / retail inducement. The market gives a temporary pop to hunt retail breakout buyers, and then violently resumes the 4H downward trend! Only authentic 4H Market Structure Shifts (MSS) are accepted to change macro bias. Counter-trend trades are strictly blocked.
            </p>
          </div>

          {/* Rule 8 */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-institutional-850 border border-slate-200 dark:border-institutional-750 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-gold-600 dark:text-gold-400 font-bold uppercase">
              <Zap className="w-4 h-4 text-gold-500" />
              <span>Rule 8: Liquidity Sweep Cycle & Half-Risk Reload Protocol</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              After an extreme liquidity pool is swept, Gold produces an initial rapid scalp move of <b>40 to 70 pips</b>. Following this initial reaction, price almost never moves straight to the destination; it pulls back towards the mid-range to grab reload liquidity. On this secondary reload entry, cut position size to <b>HALF (0.005 micro lot / 50% risk)</b> and target the main opposing HTF Order Block / Liquidity Pool!
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-institutional-800 bg-slate-50 dark:bg-institutional-850 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-600 text-black font-bold text-xs uppercase tracking-wider transition"
          >
            Acknowledge & Close
          </button>
        </div>
      </div>
    </div>
  );
};
