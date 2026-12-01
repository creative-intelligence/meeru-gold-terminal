/**
 * MEIRAJ INSTITUTIONAL GOLD TERMINAL (M-IGOS)
 * 100% Standalone Browser-Native Autonomous Engine
 *
 * Works completely independently with ZERO dependency on Antigravity or external servers.
 * Uses backend (http://localhost:8080) when available, and seamlessly runs full live analysis
 * directly in the browser via OANDA:XAUUSD + Binance klines CORS feeds if backend is offline.
 */

export interface Candle {
  time_ms: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarkedLevel {
  label: string;
  price: number;
  role: string;
  color: string;
}

export interface TimeframeMultiPoints {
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

export interface AutonomousSnapshot {
  source: 'BACKEND_AND_LIVE' | 'BROWSER_AUTONOMOUS_LIVE';
  timestamp_pkt: string;
  live_price: number;
  scanner: any;
  ranges: any;
  htf: any;
  active_trade: any;
  news: any;
}

const STORAGE_KEY_ACTIVE = 'meiraj_autonomous_active_trade_v2';
const STORAGE_KEY_HISTORY = 'meiraj_autonomous_history_v2';
const STORAGE_KEY_LAST_ENTRY_TS = 'meiraj_autonomous_last_entry_ts_v2';

const IS_LOCALHOST = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const IS_STATIC_HOST = typeof window !== 'undefined' && window.location.hostname.endsWith('.hf.space');
// The server (/api/live) is the single source of truth for every viewer. If it is not reachable
// (e.g. a purely static host) we retry every 30s and meanwhile use the in-browser fallback engine.
let backendRetryAt = 0;

const API_BASE: string =
  (import.meta as any).env?.VITE_API_URL ||
  // Vite dev server (5173) talks to the local backend; anywhere else the API is same-origin.
  (IS_LOCALHOST && typeof window !== 'undefined' && window.location.port === '5173' ? 'http://localhost:8080' : '');

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 1800): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

function getPktDateParts(): { dateLabel: string; clockStr: string; todayMidnightMs: number } {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const pkt = new Date(utcMs + 5 * 3600000);
  const dateLabel = pkt.toLocaleDateString('en-US', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }) + ' • PKT';
  const timeStr = pkt.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  // PKT midnight in true epoch ms
  const midnightPkt = new Date(pkt.getFullYear(), pkt.getMonth(), pkt.getDate(), 0, 0, 0, 0);
  const midnightUtcMs = midnightPkt.getTime() - (5 * 3600000 + now.getTimezoneOffset() * 60000);

  return {
    dateLabel,
    clockStr: `${pkt.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short' })} • ${timeStr} PKT`,
    todayMidnightMs: midnightUtcMs,
  };
}

async function fetchLiveMarketData(): Promise<{
  price: number;
  spreadOffset: number;
  c5m: Candle[];
  c15m: Candle[];
  c30m: Candle[];
  c1h: Candle[];
  c4h: Candle[];
  c1d: Candle[];
}> {
  // 1. Live OANDA:XAUUSD & PAXGUSDT quote on localhost (skip preflight-blocked scanner on .hf.space)
  let oandaPx = 0;
  let oandaHi = 0;
  let oandaLo = 0;
  let paxgPx = 0;
  let paxgHi = 0;
  let paxgLo = 0;
  if (IS_LOCALHOST && typeof window !== 'undefined' && window.location.port === '5173') {
    try {
      const tvRes = await fetchWithTimeout(
        'https://scanner.tradingview.com/global/scan',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            symbols: { tickers: ['OANDA:XAUUSD', 'BINANCE:PAXGUSDT'] },
            columns: ['close', 'open', 'high', 'low'],
          }),
        },
        3500
      );
      if (tvRes.ok) {
        const payload = await tvRes.json();
        for (const item of payload.data || []) {
          if (item.s === 'OANDA:XAUUSD' && item.d?.[0]) {
            oandaPx = Number(item.d[0]);
            oandaHi = Number(item.d[2] || oandaPx);
            oandaLo = Number(item.d[3] || oandaPx);
          }
          if (item.s === 'BINANCE:PAXGUSDT' && item.d?.[0]) {
            paxgPx = Number(item.d[0]);
            paxgHi = Number(item.d[2] || paxgPx);
            paxgLo = Number(item.d[3] || paxgPx);
          }
        }
      }
    } catch {
      // fallback below
    }
  }

  // Fallback ticker if TV scanner briefly throttles
  if (!paxgPx) {
    try {
      const bTicker = await fetchWithTimeout('https://api.binance.com/api/v3/ticker/price?symbol=PAXGUSDT', {}, 3000);
      if (bTicker.ok) {
        const bJson = await bTicker.json();
        paxgPx = Number(bJson.price);
      }
    } catch {
      // ignore
    }
  }

  if (!oandaPx && paxgPx) oandaPx = paxgPx + 4.5;
  const spreadOffset =
    oandaHi && oandaLo && paxgHi && paxgLo && oandaHi !== oandaLo && paxgHi !== paxgLo
      ? Number((((oandaHi + oandaLo) / 2) - ((paxgHi + paxgLo) / 2)).toFixed(2))
      : oandaPx && paxgPx
      ? Number((oandaPx - paxgPx).toFixed(2))
      : 4.5;

  const getKlines = async (interval: string, limit: number): Promise<Candle[]> => {
    const r = await fetchWithTimeout(
      `https://api.binance.com/api/v3/klines?symbol=PAXGUSDT&interval=${interval}&limit=${limit}`,
      {},
      4000
    );
    if (!r.ok) return [];
    const arr = await r.json();
    return (arr || []).map((k: any[]) => ({
      time_ms: Number(k[0]),
      open: Number((Number(k[1]) + spreadOffset).toFixed(2)),
      high: Number((Number(k[2]) + spreadOffset).toFixed(2)),
      low: Number((Number(k[3]) + spreadOffset).toFixed(2)),
      close: Number((Number(k[4]) + spreadOffset).toFixed(2)),
      volume: Number(k[5]),
    }));
  };

  const [c5m, c15m, c30m, c1h, c4h, c1d] = await Promise.all([
    getKlines('5m', 24),
    getKlines('15m', 60),
    getKlines('30m', 16),
    getKlines('1h', 24),
    getKlines('4h', 14),
    getKlines('1d', 30),
  ]);

  const livePrice = oandaPx || (c5m.length ? c5m[c5m.length - 1].close : 0);
  return { price: Number(livePrice.toFixed(2)), spreadOffset, c5m, c15m, c30m, c1h, c4h, c1d };
}

function extractPostImpulseWindow(candles: Candle[], minBars = 5, maxBars = 12, minImpulseUsd = 11): Candle[] {
  if (!candles || candles.length <= minBars + 1) return candles;
  const closed = candles.slice(0, -1);
  const bodies = closed.slice(-maxBars).map((c) => Math.abs(c.close - c.open));
  const avgBody = bodies.reduce((a, b) => a + b, 0) / Math.max(bodies.length, 1);
  const impulseThresh = Math.max(avgBody * 1.9, minImpulseUsd);
  const cutoff = Math.max(0, closed.length - maxBars);
  for (let i = closed.length - 1; i >= cutoff; i--) {
    const barsAfter = closed.length - 1 - i;
    if (barsAfter >= minBars && Math.abs(closed[i].close - closed[i].open) >= impulseThresh) {
      return candles.slice(i + 1);
    }
  }
  return candles.slice(-maxBars - 1);
}

function extractKeyInstitutionalPoints(c4h: Candle[], c1h: Candle[], c30m: Candle[], c15m: Candle[], currentPrice: number) {
  const keyPts: any[] = [];
  const tfConfigs: [string, Candle[], number, string, number, number][] = [
    ['4H', c4h.length > 3 ? c4h.slice(0, -1) : c4h, 4, 'PRIME', 8.0, 2.0],
    ['1H', c1h.length > 4 ? c1h.slice(0, -1) : c1h, 3, 'STRONG', 5.0, 1.2],
    ['30M', c30m.length > 5 ? c30m.slice(0, -1) : c30m, 2, 'VALID', 3.5, 0.9],
    ['15M', c15m.length > 6 ? c15m.slice(0, -1) : c15m, 1, 'MICRO', 2.5, 0.7],
  ];

  const candidates: any[] = [];
  for (const [tf, candles, rank, grade, minObDisp, minFvgGap] of tfConfigs) {
    if (candles.length < 4) continue;

    // 3-Candle Fair Value Gaps (FVGs) ranked 4H > 1H > 30M > 15M
    for (let i = candles.length - 2; i >= 1; i--) {
      const cPrev = candles[i - 1];
      const cNext = candles[i + 1];
      const after = candles.slice(i + 2);
      if (cNext.high < cPrev.low && cPrev.low - cNext.high >= minFvgGap) {
        const hi = Number(cPrev.low.toFixed(2));
        const lo = Number(cNext.high.toFixed(2));
        if (!after.some((c) => c.close > hi) && hi >= currentPrice - 2.5) {
          const taps = after.filter((c) => c.high >= lo && c.low <= hi).length;
          const mid = Number(((hi + lo) / 2).toFixed(2));
          candidates.push({ label: `${tf} Bearish FVG (${grade})`, kind: 'FVG_SUPPLY', timeframe: tf, priority_rank: rank, tf_grade: `${tf} ${grade}`, price: mid, zone_high: hi, zone_low: lo, touches: taps, status: taps === 0 ? 'FRESH' : 'TESTED', distance_pips: Number(((mid - currentPrice) * 10).toFixed(1)) });
        }
      } else if (cNext.low > cPrev.high && cNext.low - cPrev.high >= minFvgGap) {
        const hi = Number(cNext.low.toFixed(2));
        const lo = Number(cPrev.high.toFixed(2));
        if (!after.some((c) => c.close < lo) && lo <= currentPrice + 2.5) {
          const taps = after.filter((c) => c.low <= hi && c.high >= lo).length;
          const mid = Number(((hi + lo) / 2).toFixed(2));
          candidates.push({ label: `${tf} Bullish FVG (${grade})`, kind: 'FVG_DEMAND', timeframe: tf, priority_rank: rank, tf_grade: `${tf} ${grade}`, price: mid, zone_high: hi, zone_low: lo, touches: taps, status: taps === 0 ? 'FRESH' : 'TESTED', distance_pips: Number(((mid - currentPrice) * 10).toFixed(1)) });
        }
      }
    }

    // Order Blocks (4H, 1H, 30M)
    if (rank >= 2) {
      for (let i = candles.length - 2; i >= 1; i--) {
        const cur = candles[i];
        const nxt = candles[i + 1];
        const curBody = Math.abs(cur.close - cur.open);
        const nxtBody = Math.abs(nxt.close - nxt.open);
        const after = candles.slice(i + 2);
        if (cur.close > cur.open && nxt.close < nxt.open && nxtBody >= Math.max(curBody * 1.1, minObDisp)) {
          const hi = Number(cur.high.toFixed(2));
          const lo = Number(Math.min(cur.open, cur.close).toFixed(2));
          if (!after.some((c) => c.close > hi)) {
            const taps = after.filter((c) => c.high >= lo && c.low <= hi).length;
            const mid = Number(((hi + lo) / 2).toFixed(2));
            candidates.push({ label: `${tf} Bearish OB (${grade})`, kind: 'OB_SUPPLY', timeframe: tf, priority_rank: rank, tf_grade: `${tf} ${grade}`, price: mid, zone_high: hi, zone_low: lo, touches: taps, status: taps === 0 ? 'FRESH' : 'TESTED', distance_pips: Number(((mid - currentPrice) * 10).toFixed(1)) });
          }
        } else if (cur.close < cur.open && nxt.close > nxt.open && nxtBody >= Math.max(curBody * 1.1, minObDisp)) {
          const hi = Number(Math.max(cur.open, cur.close).toFixed(2));
          const lo = Number(cur.low.toFixed(2));
          if (!after.some((c) => c.close < lo)) {
            const taps = after.filter((c) => c.low <= hi && c.high >= lo).length;
            const mid = Number(((hi + lo) / 2).toFixed(2));
            candidates.push({ label: `${tf} Bullish OB (${grade})`, kind: 'OB_DEMAND', timeframe: tf, priority_rank: rank, tf_grade: `${tf} ${grade}`, price: mid, zone_high: hi, zone_low: lo, touches: taps, status: taps === 0 ? 'FRESH' : 'TESTED', distance_pips: Number(((mid - currentPrice) * 10).toFixed(1)) });
          }
        }
      }
    }
  }

  candidates.sort((a, b) => (b.priority_rank - a.priority_rank) || ((b.status === 'FRESH' ? 1 : 0) - (a.status === 'FRESH' ? 1 : 0)) || (Math.abs(a.distance_pips) - Math.abs(b.distance_pips)));
  for (const cand of candidates) {
    if (keyPts.length >= 5) break;
    if (keyPts.some((ex) => Math.abs(cand.price - ex.price) < 1.8 && cand.kind === ex.kind)) continue;
    keyPts.push(cand);
  }

  const closed4h = c4h.length > 3 ? c4h.slice(0, -1) : c4h;
  const closed1h = c1h.length > 5 ? c1h.slice(0, -1) : c1h;
  const swings: any[] = [];
  for (const [tf, arr, rank] of [['4H', closed4h, 4], ['1H', closed1h, 3]] as [string, Candle[], number][]) {
    if (arr.length < 5) continue;
    for (let i = 2; i < arr.length - 2; i++) {
      const win = arr.slice(i - 2, i + 3);
      if (arr[i].high >= Math.max(...win.map((x) => x.high))) {
        const px = Number(Math.max(arr[i].open, arr[i].close).toFixed(2));
        const touches = arr.filter((x) => Math.abs(Math.max(x.open, x.close) - px) <= 1.8).length;
        swings.push({ tf, rank, price: px, touches, type: 'RES' });
      }
      if (arr[i].low <= Math.min(...win.map((x) => x.low))) {
        const px = Number(Math.min(arr[i].open, arr[i].close).toFixed(2));
        const touches = arr.filter((x) => Math.abs(Math.min(x.open, x.close) - px) <= 1.8).length;
        swings.push({ tf, rank, price: px, touches, type: 'SUP' });
      }
    }
  }
  const kept = keyPts.map((k) => k.price);
  swings.sort((a, b) => (b.rank - a.rank) || (b.touches - a.touches));
  let sr = 0;
  for (const s of swings) {
    if (sr >= 3) break;
    if (kept.some((p) => Math.abs(s.price - p) < 2.5)) continue;
    kept.push(s.price);
    const above = s.price >= currentPrice;
    const isFlip = (s.type === 'SUP' && above) || (s.type === 'RES' && !above);
    keyPts.push({
      label: isFlip ? `${s.tf} S/R Flip Pivot` : `${s.tf} ${above ? 'Major Resistance' : 'Major Support'}`,
      kind: isFlip ? 'SR_FLIP' : above ? 'MAJOR_RESISTANCE' : 'MAJOR_SUPPORT',
      timeframe: s.tf,
      priority_rank: s.rank,
      tf_grade: `${s.tf} ${s.rank === 4 ? 'PRIME' : 'STRONG'}`,
      price: s.price,
      zone_high: Number((s.price + 0.75).toFixed(2)),
      zone_low: Number((s.price - 0.75).toFixed(2)),
      touches: s.touches,
      status: s.touches >= 2 ? 'ACTIVE' : 'TESTED',
      distance_pips: Number(((s.price - currentPrice) * 10).toFixed(1)),
    });
    sr++;
  }
  keyPts.sort((a, b) => b.price - a.price);
  return keyPts;
}

function buildDynamicPoints(candles: Candle[], tfLabel: string, color: string, fallbackPx: number): TimeframeMultiPoints {
  if (!candles || candles.length < 2) {
    const top = Number((fallbackPx + 8).toFixed(2));
    const bottom = Number((fallbackPx - 8).toFixed(2));
    return {
      timeframe: tfLabel,
      color,
      range_top: top,
      range_bottom: bottom,
      equilibrium_50: Number(fallbackPx.toFixed(2)),
      wick_high_bsl: top,
      wick_low_ssl: bottom,
      span_pips: 160,
      points: [
        { label: `${tfLabel} Top (Close)`, price: top, role: 'RESISTANCE', color },
        { label: `${tfLabel} Bottom (Close)`, price: bottom, role: 'SUPPORT', color },
      ],
    };
  }

  const closed = candles.length > 2 ? candles.slice(0, -1) : candles;
  const top = Number(Math.max(...closed.map((c) => Math.max(c.open, c.close))).toFixed(2));
  const bottom = Number(Math.min(...closed.map((c) => Math.min(c.open, c.close))).toFixed(2));
  const span = Math.max(top - bottom, 0.5);
  const eq = Number(((top + bottom) / 2).toFixed(2));
  const wHigh = Number(Math.max(...candles.map((c) => c.high)).toFixed(2));
  const wLow = Number(Math.min(...candles.map((c) => c.low)).toFixed(2));
  const lastPx = candles[candles.length - 1].close;

  const pts: MarkedLevel[] = [];
  if (wHigh >= top + 0.8) pts.push({ label: 'BSL Sweep Wick High', price: wHigh, role: 'LIQUIDITY_SWEEP', color });
  pts.push({ label: 'Range Top (Body Close)', price: top, role: 'RESISTANCE', color });

  if (closed.length >= 4) {
    const half = closed.slice(-Math.max(2, Math.floor(closed.length / 2)));
    const rTop = Number(Math.max(...half.map((c) => Math.max(c.open, c.close))).toFixed(2));
    const rBot = Number(Math.min(...half.map((c) => Math.min(c.open, c.close))).toFixed(2));
    const distinct = [rTop, rBot].filter(
      (p) => Math.abs(p - top) >= 2.5 && Math.abs(p - bottom) >= 2.5 && Math.abs(p - eq) >= 2.0
    );
    if (distinct.length > 0) {
      distinct.sort((a, b) => Math.abs(a - lastPx) - Math.abs(b - lastPx));
      pts.push({ label: 'Internal S/R Pivot', price: distinct[0], role: 'OB_ZONE', color });
    }
  }

  if (span >= 8.0) pts.push({ label: '50% Mid-Range (EQ)', price: eq, role: 'EQ', color: 'AMBER' });
  pts.push({ label: 'Range Bottom (Body Close)', price: bottom, role: 'SUPPORT', color });
  if (wLow <= bottom - 0.8) pts.push({ label: 'SSL Sweep Wick Low', price: wLow, role: 'LIQUIDITY_SWEEP', color });

  pts.sort((a, b) => b.price - a.price);

  return {
    timeframe: tfLabel,
    color,
    range_top: top,
    range_bottom: bottom,
    equilibrium_50: eq,
    wick_high_bsl: wHigh,
    wick_low_ssl: wLow,
    span_pips: Number((span * 10).toFixed(1)),
    points: pts,
  };
}

function analyzeTfbias(candles: Candle[], livePxOverride?: number): { bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; tag: string; reason: string } {
  if (!candles || candles.length < 6) return { bias: 'NEUTRAL', tag: 'NEUTRAL', reason: 'Insufficient history' };
  const closed = candles.slice(0, -1);
  const cLast = closed[closed.length - 1];
  const lpx = livePxOverride ?? candles[candles.length - 1].close;
  const prior = closed.length >= 8 ? closed.slice(-8, -1) : closed.slice(0, -1);
  const hi = Math.max(...prior.map((c) => c.high));
  const lo = Math.min(...prior.map((c) => c.low));
  const mid = (hi + lo) / 2;

  const priorBearHighs = prior.filter((c) => c.close < c.open).map((c) => c.high);
  const priorBullLows = prior.filter((c) => c.close > c.open).map((c) => c.low);
  const lastLH = priorBearHighs.length ? Math.max(...priorBearHighs.slice(-2)) : hi;
  const lastHL = priorBullLows.length ? Math.min(...priorBullLows.slice(-2)) : lo;

  const isGreen = cLast.close > cLast.open;
  const isRed = cLast.close < cLast.open;

  if (lpx > hi) {
    return { bias: 'BULLISH', tag: 'BULLISH (BOS)', reason: `Live break above swing high ${hi.toFixed(2)}` };
  }
  if (lpx < lo) {
    return { bias: 'BEARISH', tag: 'BEARISH (BOS)', reason: `Live break below swing low ${lo.toFixed(2)}` };
  }
  if (isGreen && cLast.close > lastLH && lpx >= lastHL) {
    return { bias: 'BULLISH', tag: 'BULLISH (MSS)', reason: `Bullish MSS close above ${lastLH.toFixed(2)}` };
  }
  if (isRed && cLast.close < lastHL && lpx <= lastLH) {
    return { bias: 'BEARISH', tag: 'BEARISH (MSS)', reason: `Bearish MSS close below ${lastHL.toFixed(2)}` };
  }
  if (lpx >= mid && cLast.close >= mid) {
    return { bias: 'BULLISH', tag: 'BULLISH', reason: `Holding bullish structure above mid ${mid.toFixed(2)}` };
  }
  if (lpx < mid && cLast.close < mid) {
    return { bias: 'BEARISH', tag: 'BEARISH', reason: `Holding bearish structure below mid ${mid.toFixed(2)}` };
  }
  const b = lpx < mid ? 'BEARISH' : 'BULLISH';
  return { bias: b, tag: b, reason: `Price ${lpx.toFixed(2)} vs Swing Mid ${mid.toFixed(2)}` };
}

function updateBrowserActiveTrade(livePx: number, setup: any, newsLockout = false): any {
  // Purge legacy v1 localStorage keys that could hold stale counter-trend positions
  localStorage.removeItem('meiraj_autonomous_active_trade_v1');
  localStorage.removeItem('meiraj_autonomous_history_v1');
  localStorage.removeItem('meiraj_autonomous_last_entry_ts_v1');

  const activeRaw = localStorage.getItem(STORAGE_KEY_ACTIVE);
  const active = activeRaw ? JSON.parse(activeRaw) : null;

  if (active) {
    // Invalidate immediately if 4H bias shifted against this standalone simulated trade
    if (setup?.direction && active.direction !== setup.direction) {
      const historyRaw = localStorage.getItem(STORAGE_KEY_HISTORY);
      const history = historyRaw ? JSON.parse(historyRaw) : [];
      history.push({ ...active, closed_at: new Date().toISOString(), outcome: 'BIAS_INVALIDATED' });
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history));
      localStorage.removeItem(STORAGE_KEY_ACTIVE);
      return { status: 'NO_ACTIVE_POSITION' };
    }

    active.current_price = livePx;
    const pips = active.direction === 'SELL' ? (active.entry_price - livePx) * 10 : (livePx - active.entry_price) * 10;
    active.floating_pips = Number(pips.toFixed(1));
    active.floating_pnl_usd = Number((pips * 0.1).toFixed(2));
    if (active.floating_pips > (active.peak_pips_profit || 0)) active.peak_pips_profit = active.floating_pips;

    if (!active.is_be_locked && active.floating_pips >= 30.0) {
      active.sl_price = active.entry_price;
      active.is_be_locked = true;
      active.status = 'RUNNING_RISK_FREE';
    }
    if (!active.is_tp1_hit) {
      if ((active.direction === 'SELL' && livePx <= active.tp1_price) || (active.direction === 'BUY' && livePx >= active.tp1_price)) {
        active.is_tp1_hit = true;
        active.is_be_locked = true;
        active.sl_price = active.entry_price;
      }
    }

    const hitTP2 = (active.direction === 'SELL' && livePx <= active.tp2_price) || (active.direction === 'BUY' && livePx >= active.tp2_price);
    const hitSL = (active.direction === 'SELL' && livePx >= active.sl_price) || (active.direction === 'BUY' && livePx <= active.sl_price);

    if (hitTP2 || hitSL) {
      const historyRaw = localStorage.getItem(STORAGE_KEY_HISTORY);
      const history = historyRaw ? JSON.parse(historyRaw) : [];
      history.push({ ...active, closed_at: new Date().toISOString(), outcome: hitTP2 ? 'WIN' : active.is_be_locked ? 'BREAK_EVEN' : 'LOSS' });
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history));
      localStorage.removeItem(STORAGE_KEY_ACTIVE);
      return { status: 'NO_ACTIVE_POSITION' };
    }

    localStorage.setItem(STORAGE_KEY_ACTIVE, JSON.stringify(active));
    return active;
  }

  // Auto-open only if scanner confirms a valid trade, no news lockout, and 15-min cooldown respected
  if (setup?.has_trade && !newsLockout) {
    const lastEntryTs = Number(localStorage.getItem(STORAGE_KEY_LAST_ENTRY_TS) || 0);
    const nowTs = Date.now();
    if (nowTs - lastEntryTs >= 15 * 60 * 1000) {
      const newTrade = {
        trade_id: `AUTO_${nowTs}`,
        symbol: 'OANDA:XAUUSD',
        direction: setup.direction,
        entry_price: setup.entry,
        current_price: livePx,
        sl_price: setup.stop_loss,
        be_trigger_price: setup.be_trigger,
        is_be_locked: false,
        tp1_price: setup.tp1,
        is_tp1_hit: false,
        tp2_price: setup.tp2,
        lot_size: setup.recommended_lot,
        floating_pips: 0.0,
        floating_pnl_usd: 0.0,
        peak_pips_profit: 0.0,
        status: 'RUNNING_ACTIVE',
      };
      localStorage.setItem(STORAGE_KEY_ACTIVE, JSON.stringify(newTrade));
      localStorage.setItem(STORAGE_KEY_LAST_ENTRY_TS, String(nowTs));
      return newTrade;
    }
  }

  return { status: 'NO_ACTIVE_POSITION' };
}

function formatPktTime(d: Date): string {
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  const pkt = new Date(utc + 5 * 3600000);
  return pkt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) + ' PKT';
}

async function fetchDynamicBrowserNews(clockStr: string): Promise<any> {
  let raw: any[] = [];
  const newsUrls = IS_LOCALHOST && typeof window !== 'undefined' && window.location.port === '5173'
    ? ['/ff-calendar', '/forexfactory_cache.json']
    : ['/forexfactory_cache.json'];
  for (const url of newsUrls) {
    try {
      const r = await fetchWithTimeout(url, {}, 2500);
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data) && data.length > 0) {
          raw = data;
          break;
        }
      }
    } catch {
      // try next
    }
  }

  const nowMs = Date.now();
  const utcNow = nowMs + new Date().getTimezoneOffset() * 60000;
  const pktNow = new Date(utcNow + 5 * 3600000);
  const todayStr = `${pktNow.getFullYear()}-${pktNow.getMonth()}-${pktNow.getDate()}`;

  let isRedLock = false;
  let isOrangeLock = false;
  let lockoutReason = 'No Red or Orange USD news window active. Normal trading allowed.';
  let nextEvent: any = null;
  let minMins = 999999;
  const todayEvents: any[] = [];

  raw.forEach((item, idx) => {
    if (String(item.country || '').toUpperCase() !== 'USD') return;
    const rawImp = String(item.impact || '').toUpperCase();
    const title = String(item.title || '');
    const impact =
      rawImp === 'HIGH' || ['non-farm', 'nfp', 'cpi', 'fomc', 'interest rate', 'powell'].some((k) => title.toLowerCase().includes(k))
        ? 'HIGH'
        : rawImp === 'MEDIUM'
        ? 'MEDIUM'
        : 'LOW';

    const evDate = new Date(item.date);
    if (isNaN(evDate.getTime())) return;
    const diffMin = Math.floor((evDate.getTime() - nowMs) / 60000);

    const startD = new Date(evDate.getTime() - 30 * 60000);
    const endD = new Date(evDate.getTime() + 15 * 60000);
    const lockoutWin = `${formatPktTime(startD).replace(' PKT', '')} - ${formatPktTime(endD)}`;

    let activeLock = false;
    if ((impact === 'HIGH' || impact === 'MEDIUM') && diffMin >= -15 && diffMin <= 30) {
      activeLock = true;
      if (impact === 'HIGH') isRedLock = true;
      else isOrangeLock = true;
      const badge = impact === 'HIGH' ? '🔴 RED USD NEWS' : '🟠 ORANGE USD NEWS';
      const timing = diffMin > 0 ? `${diffMin}m before` : diffMin === 0 ? 'LIVE NOW' : `${Math.abs(diffMin)}m post`;
      lockoutReason = `🚨 NEWS TIME • NO TRADING! ${badge}: '${title}' (${timing} • Window: ${lockoutWin})`;
    }

    if (diffMin >= -15 && diffMin < minMins && (impact === 'HIGH' || impact === 'MEDIUM')) {
      minMins = diffMin;
      nextEvent = {
        title,
        time_pkt: formatPktTime(evDate),
        minutes_until: Math.max(diffMin, 0),
        impact,
        lockout_window: lockoutWin,
      };
    }

    const evPkt = new Date(evDate.getTime() + evDate.getTimezoneOffset() * 60000 + 5 * 3600000);
    const evDayStr = `${evPkt.getFullYear()}-${evPkt.getMonth()}-${evPkt.getDate()}`;
    if (evDayStr === todayStr) {
      todayEvents.push({
        id: `ff_usd_${idx}`,
        title,
        currency: 'USD',
        impact,
        forecast: String(item.forecast || '--'),
        previous: String(item.previous || '--'),
        actual: String(item.actual || '--'),
        date_str: evPkt.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short' }),
        time_est: evDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' }) + ' EST',
        time_pkt: formatPktTime(evDate),
        is_active_lockout: activeLock,
        lockout_window: lockoutWin,
        minutes_until: diffMin,
        is_today: true,
      });
    }
  });

  const rank: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  todayEvents.sort((a, b) => (rank[a.impact] ?? 3) - (rank[b.impact] ?? 3) || a.minutes_until - b.minutes_until);
  const isLockout = isRedLock || isOrangeLock;

  return {
    is_lockout_active: isLockout,
    is_caution_active: isOrangeLock,
    folder_state: isRedLock ? 'RED_FOLDER_NO_TRADING' : isOrangeLock ? 'ORANGE_FOLDER_NO_TRADING' : 'GOOD_TO_GO',
    folder_color: isRedLock ? 'RED' : isOrangeLock ? 'ORANGE' : 'GREEN',
    current_time_pkt: clockStr,
    lockout_reason: lockoutReason,
    next_high_impact_event: nextEvent,
    today_events: todayEvents,
  };
}

export async function runAutonomousCycle(): Promise<AutonomousSnapshot> {
  const { dateLabel, clockStr, todayMidnightMs } = getPktDateParts();

  // Shared server snapshot: same price/setup/news for everyone, computed once on the server.
  if (Date.now() >= backendRetryAt) {
    try {
      const res = await fetchWithTimeout(`${API_BASE}/api/live`, {}, 7000);
      const isJson = (res.headers.get('content-type') || '').includes('json');
      if (res.ok && isJson) {
        const live = await res.json();
        if (live?.scanner?.setup && live?.ranges && live?.htf) {
          return {
            source: 'BACKEND_AND_LIVE',
            timestamp_pkt: live.scanner.timestamp_pkt || clockStr,
            live_price: live.scanner.setup.current_price || live.ranges.current_price,
            scanner: live.scanner,
            ranges: live.ranges,
            htf: live.htf,
            active_trade: live.active_trade || { status: 'NO_ACTIVE_POSITION' },
            news: live.news || { is_lockout_active: false, current_time_pkt: clockStr, lockout_reason: '' },
          };
        }
      }
      if (res.status !== 503) backendRetryAt = Date.now() + 30000; // 503 = server warming up, retry next tick
    } catch {
      backendRetryAt = Date.now() + 30000; // fall through to browser fallback engine
    }
  }

  // BROWSER-NATIVE AUTONOMOUS EXECUTION (Zero backend/Antigravity needed!)
  const [{ price, c5m, c15m, c30m, c1h, c4h, c1d }, browserNews] = await Promise.all([
    fetchLiveMarketData(),
    fetchDynamicBrowserNews(clockStr),
  ]);
  const newsOk = !browserNews.is_lockout_active;

  const c1hToday = c1h.filter((c) => c.time_ms >= todayMidnightMs);
  const c1hBase = c1hToday.length >= 3 ? c1hToday : c1h.slice(-8);
  const c4hActive = extractPostImpulseWindow(c4h, 5, 8, 28);
  const c1hActive = extractPostImpulseWindow(c1hBase, 2, 8, 15);
  const c30mActive = extractPostImpulseWindow(c30m, 4, 10, 14);
  const c15mActive = extractPostImpulseWindow(c15m, 6, 14, 11);

  const h4Multi = buildDynamicPoints(c4hActive, '4H HTF', 'RED', price);
  const h1Pts = buildDynamicPoints(c1hActive, '1H Today', 'RED', price);
  const ltf30m = buildDynamicPoints(c30mActive, '30M', 'WHITE', price);
  const ltf15m = buildDynamicPoints(c15mActive, '15M', 'WHITE', price);
  const ltfPts = Math.abs(ltf30m.range_top - ltf15m.range_top) <= 3.0 ? ltf15m : ltf30m;

  const shares1h =
    Math.abs(h1Pts.range_top - ltfPts.range_top) <= 3.0 &&
    Math.abs(h1Pts.range_bottom - ltfPts.range_bottom) <= 3.0;
  ltfPts.timeframe = shares1h ? '1H / 30M / 15M / 5M (Shared Active Box)' : '30M / 15M / 5M (Active Intraday Box)';

  // Conditional 5M Internal Box
  let m5Internal: TimeframeMultiPoints | null = null;
  if (c5m.length >= 9) {
    const win = c5m.slice(-9, -1);
    const bHi = Math.max(...win.map((c) => Math.max(c.open, c.close)));
    const bLo = Math.min(...win.map((c) => Math.min(c.open, c.close)));
    const m5Span = bHi - bLo;
    const mainSpan = Math.max(ltfPts.range_top - ltfPts.range_bottom, 1);
    const bulls = win.filter((c) => c.close >= c.open).length;
    const bears = win.filter((c) => c.close < c.open).length;
    if (m5Span >= 4 && m5Span <= mainSpan * 0.65 && bHi <= ltfPts.range_top + 1 && bLo >= ltfPts.range_bottom - 1 && bulls >= 2 && bears >= 2) {
      m5Internal = buildDynamicPoints(c5m.slice(-9), '5M Internal Box', 'WHITE', price);
    }
  }

  const ranges = {
    date_label: dateLabel,
    current_price: price,
    shared_1h_with_ltf: shares1h,
    h4_multi: h4Multi,
    h1_multi: shares1h ? null : h1Pts,
    ltf_shared_multi: ltfPts,
    m5_internal_multi: m5Internal,
    key_points: extractKeyInstitutionalPoints(c4h, c1h, c30m, c15m, price),
  };

  // Unified HTF Levels & 4H Trend (Single Source of Truth!)
  const pmh = c1d.length >= 2 ? Math.max(...c1d.slice(0, -1).map((c) => c.high)) : price + 100;
  const pml = c1d.length >= 2 ? Math.min(...c1d.slice(0, -1).map((c) => c.low)) : price - 100;
  const wSlice = c1d.length >= 8 ? c1d.slice(-8, -1) : c1d;
  const pwh = wSlice.length ? Math.max(...wSlice.map((c) => c.high)) : price + 60;
  const pwl = wSlice.length ? Math.min(...wSlice.map((c) => c.low)) : price - 60;
  const pd = c1d.length >= 2 ? c1d[c1d.length - 2] : { high: price + 35, low: price - 35 };
  const dailyEq = Number(((pd.high + pd.low) / 2).toFixed(2));
  const weeklyEq = Number(((pwh + pwl) / 2).toFixed(2));
  const h4Raw = analyzeTfbias(c4h, price);
  const unified4hTrend: 'BEARISH' | 'BULLISH' =
    h4Raw.bias === 'BULLISH' || h4Raw.bias === 'BEARISH'
      ? h4Raw.bias
      : price < dailyEq
      ? 'BEARISH'
      : 'BULLISH';

  const h4Bias = h4Raw.bias === unified4hTrend ? h4Raw : { bias: unified4hTrend, tag: unified4hTrend, reason: `Price ${price.toFixed(2)} vs Daily EQ ${dailyEq.toFixed(2)}` };
  const h1Bias = analyzeTfbias(c1h, price);
  const m30Bias = analyzeTfbias(c30m, price);
  const m15Bias = analyzeTfbias(c15m, price);
  const m5Bias = analyzeTfbias(c5m, price);
  const htfAligned = unified4hTrend === h1Bias.bias;
  const effBottom = m5Internal && m5Internal.span_pips >= 50 && price >= m5Internal.range_bottom - 3 ? m5Internal.range_bottom : ltfPts.range_bottom;
  const effTop = m5Internal && m5Internal.span_pips >= 50 && price >= m5Internal.range_bottom - 3 ? m5Internal.range_top : ltfPts.range_top;
  const effSpan = Math.max(effTop - effBottom, 3);

  const cClosed = c5m.length >= 2 ? c5m[c5m.length - 2] : { open: price, high: price, low: price, close: price, volume: 0, time_ms: 0 };
  const cForming = c5m.length >= 1 ? c5m[c5m.length - 1] : cClosed;
  const recentSlice = c5m.length >= 4 ? c5m.slice(-4, -1) : [cClosed];
  const recentLow = Math.min(...recentSlice.map((c) => c.low));
  const recentHigh = Math.max(...recentSlice.map((c) => c.high));
  const priorWin = c5m.length >= 8 ? c5m.slice(-8, -2) : recentSlice;
  const priorLow = Math.min(...priorWin.map((c) => c.low));
  const priorHigh = Math.max(...priorWin.map((c) => c.high));

  let hasTrade = false;
  const direction: 'BUY' | 'SELL' = unified4hTrend === 'BEARISH' ? 'SELL' : 'BUY';
  let setupName = `Scanning ${direction} Setup (4H ${unified4hTrend} Locked)`;
  const entry = price;
  let sl = price;
  let beTrigger = price;
  let tp1 = ltfPts.equilibrium_50;
  let tp2 = direction === 'SELL' ? effBottom : effTop;
  let modeLabel = '';
  let waitingReason = '';

  const premiumZoneMin = effBottom + effSpan * 0.65;
  const discountZoneMax = effBottom + effSpan * 0.35;

  const sellPoiCands = (ranges.key_points || [])
    .filter(
      (kp: any) =>
        ['OB_SUPPLY', 'FVG_SUPPLY', '4H_OB_SUPPLY', 'MAJOR_RESISTANCE', 'SR_FLIP'].includes(kp.kind) &&
        recentHigh >= kp.zone_low - 1.5 &&
        recentHigh <= kp.zone_high + 3.5 &&
        price >= kp.zone_low - 3.5
    )
    .sort((a: any, b: any) => ((b.priority_rank || 1) - (a.priority_rank || 1)) || ((b.status === 'FRESH' ? 1 : 0) - (a.status === 'FRESH' ? 1 : 0)));
  const nearbySellPoi = sellPoiCands[0];

  const buyPoiCands = (ranges.key_points || [])
    .filter(
      (kp: any) =>
        ['OB_DEMAND', 'FVG_DEMAND', '4H_OB_DEMAND', 'MAJOR_SUPPORT', 'SR_FLIP'].includes(kp.kind) &&
        recentLow >= kp.zone_low - 3.5 &&
        recentLow <= kp.zone_high + 1.5 &&
        price <= kp.zone_high + 3.5
    )
    .sort((a: any, b: any) => ((b.priority_rank || 1) - (a.priority_rank || 1)) || ((b.status === 'FRESH' ? 1 : 0) - (a.status === 'FRESH' ? 1 : 0)));
  const nearbyBuyPoi = buyPoiCands[0];

  const poiSslSwept = Boolean(nearbyBuyPoi) && (recentLow <= nearbyBuyPoi.zone_high + 0.5 || recentLow <= priorLow + 0.5);
  const poiBslSwept = Boolean(nearbySellPoi) && (recentHigh >= nearbySellPoi.zone_low - 0.5 || recentHigh >= priorHigh - 0.5);

  const sslSwept = recentLow <= effBottom + 0.5 || recentLow <= ltfPts.range_bottom + 0.5 || poiSslSwept;
  const bslSwept = recentHigh >= effTop - 0.5 || recentHigh >= ltfPts.range_top - 0.5 || poiBslSwept;
  const bull5m = cClosed.close > cClosed.open && (cClosed.close >= effBottom || Boolean(nearbyBuyPoi));
  const bear5m = cClosed.close < cClosed.open && (cClosed.close <= effTop || Boolean(nearbySellPoi));

  const downTargets = [effBottom, h4Multi.range_bottom, ...(ranges.key_points || []).map((k: any) => k.price)]
    .filter((p: number) => p <= entry - 5.0)
    .sort((a: number, b: number) => b - a);
  const validSellTp2 = downTargets[0] ?? Number((entry - Math.max(effSpan * 0.8, 10)).toFixed(2));

  const upTargets = [effTop, h4Multi.range_top, ...(ranges.key_points || []).map((k: any) => k.price)]
    .filter((p: number) => p >= entry + 5.0)
    .sort((a: number, b: number) => a - b);
  const validBuyTp2 = upTargets[0] ?? Number((entry + Math.max(effSpan * 0.8, 10)).toFixed(2));

  if (direction === 'SELL') {
    const inSellEdge = price >= premiumZoneMin || recentHigh >= effTop - 1.0 || Boolean(nearbySellPoi);
    if (newsOk && htfAligned && inSellEdge && bslSwept && bear5m && entry - validSellTp2 >= 4.0) {
      hasTrade = true;
      const poiTag = nearbySellPoi?.label || 'Range Top Supply';
      setupName = `Meiraj Autonomous ${poiTag} Short (Target ${validSellTp2.toFixed(2)})`;
      sl = Number(Math.min(Math.max(recentHigh, cClosed.high) + 1.8, price + 6.0).toFixed(2));
      beTrigger = Number((price - 3.0).toFixed(2));
      tp2 = Number(validSellTp2.toFixed(2));
      tp1 = Number((entry - Math.max((entry - tp2) * 0.45, 4.5)).toFixed(2));
      modeLabel = `4H+1H Bearish Aligned • Short ${poiTag} ➔ TP1 (${tp1.toFixed(2)}) ➔ TP2 (${tp2.toFixed(2)})`;
      waitingReason = '🔥 SELL SETUP CONFIRMED: 4H & 1H Bearish + BSL Sweep + Bearish 5M Close!';
    } else {
      sl = Number(Math.min(Math.max(ltfPts.wick_high_bsl, effTop) + 2.0, effTop + 6.0).toFixed(2));
      beTrigger = Number((price - 3.0).toFixed(2));
      tp2 = Number(validSellTp2.toFixed(2));
      tp1 = Number((entry - Math.max((entry - tp2) * 0.45, 4.5)).toFixed(2));
      modeLabel = !newsOk
        ? 'NEWS TIME • NO TRADING'
        : !htfAligned
        ? `HTF Conflict (4H ${unified4hTrend} vs 1H ${h1Bias.bias}) — Wait`
        : 'Wait for SELL Edge / POI • Counter-Trend BUY Blocked';
      waitingReason = !newsOk
        ? browserNews.lockout_reason
        : !htfAligned
        ? `HTF Mismatch: 4H is ${unified4hTrend} while 1H is ${h1Bias.bias}. Waiting for both to align BEARISH.`
        : !inSellEdge
        ? `4H & 1H bias is BEARISH (Buys blocked). Wait for price (${price.toFixed(2)}) to reach Range Top (${effTop.toFixed(2)}) / Premium (${premiumZoneMin.toFixed(2)}+) and reject bearish on 5M.`
        : bslSwept && cForming.close < cForming.open
        ? `Supply swept near ${recentHigh.toFixed(2)} and live 5M candle is forming bearish. Waiting for candle close.`
        : `Price (${price.toFixed(2)}) is at ${nearbySellPoi?.label || 'upper supply edge'} — waiting for BSL sweep + closed 5M bearish rejection.`;
    }
  } else {
    const inBuyEdge = price <= discountZoneMax || recentLow <= effBottom + 1.0 || Boolean(nearbyBuyPoi);
    if (newsOk && htfAligned && inBuyEdge && sslSwept && bull5m && validBuyTp2 - entry >= 4.0) {
      hasTrade = true;
      const poiTag = nearbyBuyPoi?.label || 'Range Bottom Demand';
      setupName = `Meiraj Autonomous ${poiTag} Long (Target ${validBuyTp2.toFixed(2)})`;
      sl = Number(Math.max(Math.min(recentLow, cClosed.low) - 1.8, price - 6.0).toFixed(2));
      beTrigger = Number((price + 3.0).toFixed(2));
      tp2 = Number(validBuyTp2.toFixed(2));
      tp1 = Number((entry + Math.max((tp2 - entry) * 0.45, 4.5)).toFixed(2));
      modeLabel = `4H+1H Bullish Aligned • Long ${poiTag} ➔ TP1 (${tp1.toFixed(2)}) ➔ TP2 (${tp2.toFixed(2)})`;
      waitingReason = '🔥 BUY SETUP CONFIRMED: 4H & 1H Bullish + SSL Sweep + Bullish 5M Close!';
    } else {
      sl = Number(Math.max(Math.min(ltfPts.wick_low_ssl, effBottom) - 2.0, effBottom - 6.0).toFixed(2));
      beTrigger = Number((price + 3.0).toFixed(2));
      tp2 = Number(validBuyTp2.toFixed(2));
      tp1 = Number((entry + Math.max((tp2 - entry) * 0.45, 4.5)).toFixed(2));
      modeLabel = !newsOk
        ? 'NEWS TIME • NO TRADING'
        : !htfAligned
        ? `HTF Conflict (4H ${unified4hTrend} vs 1H ${h1Bias.bias}) — Wait`
        : 'Wait for BUY POI / Pullback • Counter-Trend SELL Blocked';
      const nearestSup = [...(ranges.key_points || [])].sort((a: any, b: any) => b.price - a.price).find((k: any) => k.price <= price);
      const pullbackTxt = nearestSup ? `${nearestSup.label} (${nearestSup.zone_low.toFixed(2)}–${nearestSup.zone_high.toFixed(2)})` : `Discount (${discountZoneMax.toFixed(2)})`;
      waitingReason = !newsOk
        ? browserNews.lockout_reason
        : !htfAligned
        ? `HTF Mismatch: 4H is ${unified4hTrend} while 1H is ${h1Bias.bias}. Waiting for both to align BULLISH.`
        : !inBuyEdge
        ? `4H & 1H bias is BULLISH (Sells blocked). Wait for pullback to ${pullbackTxt} with a closed 5M bullish confirmation.`
        : sslSwept && cForming.close > cForming.open
        ? `SSL swept near ${recentLow.toFixed(2)} and live 5M candle is forming bullish. Waiting for candle close.`
        : `Price (${price.toFixed(2)}) is testing ${nearbyBuyPoi?.label || 'demand edge'}, waiting for SSL sweep + closed 5M bullish confirmation.`;
    }
  }

  const riskPips = Number((Math.abs(entry - sl) * 10).toFixed(1));
  const tp1Pips = Number((Math.abs(entry - tp1) * 10).toFixed(1));
  const tp2Pips = Number((Math.abs(entry - tp2) * 10).toFixed(1));
  const poiHit = direction === 'SELL' ? nearbySellPoi : nearbyBuyPoi;
  const edgePass = direction === 'SELL' ? price >= premiumZoneMin || Boolean(nearbySellPoi) : price <= discountZoneMax || Boolean(nearbyBuyPoi);
  const sweepPass = direction === 'SELL' ? bslSwept : sslSwept;

  const nearestWatchBuy = poiHit || [...(ranges.key_points || [])].sort((a: any, b: any) => b.price - a.price).find((k: any) => k.price <= price);
  const dynamicWatchZone =
    direction === 'SELL'
      ? poiHit
        ? `${poiHit.zone_low.toFixed(2)} — ${poiHit.zone_high.toFixed(2)} (${poiHit.label}) • TP ${tp2.toFixed(2)}`
        : `${effTop.toFixed(2)} — ${Math.max(ltfPts.wick_high_bsl, effTop).toFixed(2)} (SELL Edge) • TP ${tp2.toFixed(2)}`
      : nearestWatchBuy
      ? `${nearestWatchBuy.zone_low.toFixed(2)} — ${nearestWatchBuy.zone_high.toFixed(2)} (${nearestWatchBuy.label}) • TP ${tp2.toFixed(2)}`
      : `${Math.min(ltfPts.wick_low_ssl, effBottom).toFixed(2)} — ${effBottom.toFixed(2)} (BUY Edge) • TP ${tp2.toFixed(2)}`;

  const setupPayload = {
    has_trade: hasTrade,
    is_active: hasTrade,
    status: hasTrade ? 'SETUP_CONFIRMED' : !newsOk ? 'NEWS_FREEZE' : 'NO_TRADE_WAITING',
    direction,
    setup_name: setupName,
    trade_mode: hasTrade ? 'CONFIRMED_EDGE' : 'WAITING_CONFLUENCE',
    mode_label: modeLabel,
    entry,
    stop_loss: sl,
    risk_pips: riskPips,
    be_trigger: beTrigger,
    be_pips: 30,
    tp1,
    tp1_pips: tp1Pips,
    tp2,
    tp2_pips: tp2Pips,
    rr_ratio: `1 : ${(tp2Pips / Math.max(riskPips, 1)).toFixed(2)}`,
    recommended_lot: 0.01,
    is_reload: false,
    waiting_reason: waitingReason,
    watch_zone: dynamicWatchZone,
    required_confirmation: direction === 'SELL' ? 'BSL sweep + Bearish 5M close' : 'SSL sweep into POI/Edge + Bullish 5M close',
    rule_checks: [
      { rule: '1. USD News Firewall (Red/Orange)', passed: newsOk, detail: browserNews.folder_state },
      { rule: `2. 4H & 1H Aligned (${direction} Only)`, passed: htfAligned, detail: `4H: ${unified4hTrend} | Daily EQ: ${dailyEq.toFixed(2)} | 1H: ${h1Bias.bias}` },
      { rule: `3. FVG / OB / Edge + Sweep [${effBottom.toFixed(2)}–${effTop.toFixed(2)}]`, passed: edgePass && sweepPass, detail: `POI: ${poiHit ? poiHit.label : edgePass ? 'YES' : 'NO'} | Sweep: ${sweepPass ? 'YES' : 'NO'}` },
      { rule: '4. Closed 5M Confirmation', passed: hasTrade, detail: `Closed: ${cClosed.open.toFixed(2)}➔${cClosed.close.toFixed(2)} | Live: ${cForming.close.toFixed(2)}` },
    ],
    mtf_bias: { h4: h4Bias, h1: h1Bias, m30: m30Bias, m15: m15Bias, m5: m5Bias },
    action_guide: waitingReason,
    news_status: browserNews.folder_state,
    current_price: price,
  };

  const htf = {
    previous_month_high: Number(pmh.toFixed(2)),
    previous_month_low: Number(pml.toFixed(2)),
    monthly_equilibrium: Number(((pmh + pml) / 2).toFixed(2)),
    monthly_bias: price < (pmh + pml) / 2 ? 'BEARISH_CORRECTION' : 'BULLISH_EXPANSION',
    previous_week_high: Number(pwh.toFixed(2)),
    previous_week_low: Number(pwl.toFixed(2)),
    weekly_equilibrium: weeklyEq,
    weekly_bias: price < weeklyEq ? 'BEARISH' : 'BULLISH',
    previous_day_high: Number(pd.high.toFixed(2)),
    previous_day_low: Number(pd.low.toFixed(2)),
    daily_equilibrium: dailyEq,
    daily_bias: price < dailyEq ? 'BEARISH' : 'BULLISH',
    h4_trend: unified4hTrend,
    h4_mss_status: `AUTHENTIC_${unified4hTrend}_MSS`,
    h1_choch_status: `1H_${h1Bias.bias}`,
    authenticity_verdict: `4H Trend is ${unified4hTrend}: Only take ${direction} setups at range edges.`,
    massive_move_forecast: `Live OANDA:XAUUSD at ${price.toFixed(2)} (Daily EQ: ${dailyEq.toFixed(2)}). Watching [${effBottom.toFixed(2)} — ${effTop.toFixed(2)}] edges.`,
  };

  const activeTrade = updateBrowserActiveTrade(price, setupPayload, !newsOk);

  return {
    source: 'BROWSER_AUTONOMOUS_LIVE',
    timestamp_pkt: clockStr,
    live_price: price,
    scanner: { status: setupPayload.status, has_trade: hasTrade, setup: setupPayload, ranges, timestamp_pkt: clockStr },
    ranges,
    htf,
    active_trade: activeTrade,
    news: browserNews,
  };
}
