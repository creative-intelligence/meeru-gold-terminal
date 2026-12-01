import os
import urllib.request
import json
import time
import logging
import threading
from typing import Dict, List, Any, Tuple, Optional

from . import config  # noqa: F401  (loads .env so OANDA_* variables are available)

logger = logging.getLogger(__name__)

_OANDA_GRAN = {"5m": "M5", "15m": "M15", "30m": "M30", "1h": "H1", "4h": "H4", "1d": "D"}
_OANDA_RETRY_AFTER_SEC = 60.0


class _Backoff(Exception):
    pass

class LiveMarketService:
    """
    Fetches live OANDA:XAUUSD spot price & intraday OHLC candles.
    Uses TradingView's public scanner for exact OANDA:XAUUSD spot price,
    combined with continuous klines adjusted by the live OANDA spread.
    """
    _cache_price: float = 0.0
    _cache_ts: float = 0.0
    _cache_oanda_stats: Dict[str, float] = {}
    _klines_cache: Dict[str, Tuple[float, List[Dict[str, float]]]] = {}
    _quote_lock = threading.Lock()
    _klines_lock = threading.Lock()
    _oanda_down_until: float = 0.0
    _oanda_daily: Tuple[float, Dict[str, float]] = (0.0, {})
    last_source: str = "STARTING"
    _tv_down_until: float = 0.0
    _QUOTE_TTL = 2.0  # one upstream quote per ~2s no matter how many viewers/engines ask

    # ---------------- OANDA (official practice/live REST API) ----------------
    @classmethod
    def oanda_configured(cls) -> bool:
        return bool(os.environ.get("OANDA_TOKEN", "").strip() and os.environ.get("OANDA_ACCOUNT_ID", "").strip())

    @classmethod
    def _oanda_get(cls, path: str) -> Optional[dict]:
        """GET from OANDA. Returns None (and backs off 60s) on any failure so callers fall back."""
        if not cls.oanda_configured() or time.time() < cls._oanda_down_until:
            return None
        host = "api-fxtrade.oanda.com" if os.environ.get("OANDA_ENV", "practice").lower() == "live" else "api-fxpractice.oanda.com"
        try:
            req = urllib.request.Request(
                f"https://{host}{path}",
                headers={
                    "Authorization": f"Bearer {os.environ['OANDA_TOKEN'].strip()}",
                    "Accept-Datetime-Format": "UNIX",
                },
            )
            with urllib.request.urlopen(req, timeout=5.0) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:  # never log the token
            cls._oanda_down_until = time.time() + _OANDA_RETRY_AFTER_SEC
            logger.warning(f"OANDA request failed ({type(e).__name__}); falling back for {int(_OANDA_RETRY_AFTER_SEC)}s")
            return None

    @classmethod
    def _oanda_candles(cls, interval: str, limit: int) -> List[Dict[str, float]]:
        gran = _OANDA_GRAN.get(interval)
        if not gran:
            return []
        data = cls._oanda_get(f"/v3/instruments/XAU_USD/candles?granularity={gran}&count={int(limit)}&price=M")
        out: List[Dict[str, float]] = []
        for c in (data or {}).get("candles", []):
            m = c.get("mid")
            if not m:
                continue
            out.append({
                "time_ms": int(float(c["time"]) * 1000),
                "open": round(float(m["o"]), 2),
                "high": round(float(m["h"]), 2),
                "low": round(float(m["l"]), 2),
                "close": round(float(m["c"]), 2),
                "volume": float(c.get("volume", 0)),
            })
        return out

    @classmethod
    def _oanda_quote(cls) -> Optional[Dict[str, float]]:
        acc = os.environ.get("OANDA_ACCOUNT_ID", "").strip()
        data = cls._oanda_get(f"/v3/accounts/{acc}/pricing?instruments=XAU_USD")
        try:
            p = data["prices"][0]
            px = (float(p["bids"][0]["price"]) + float(p["asks"][0]["price"])) / 2.0
        except Exception:
            return None
        ts, daily = cls._oanda_daily
        if time.time() - ts > 60 or not daily:
            d = cls._oanda_candles("1d", 1)
            if d:
                daily = {"open": d[-1]["open"], "high": d[-1]["high"], "low": d[-1]["low"]}
                cls._oanda_daily = (time.time(), daily)
        return {
            "price": round(px, 2),
            "open": daily.get("open", round(px, 2)),
            "high": max(daily.get("high", px), round(px, 2)),
            "low": min(daily.get("low", px), round(px, 2)),
            "spread_offset": 0.0,
        }

    @classmethod
    def get_live_oanda_quote(cls) -> Dict[str, float]:
        now = time.time()
        if cls._cache_oanda_stats and (now - cls._cache_ts) < cls._QUOTE_TTL:
            return cls._cache_oanda_stats

        with cls._quote_lock:
            now = time.time()
            if cls._cache_oanda_stats and (now - cls._cache_ts) < cls._QUOTE_TTL:
                return cls._cache_oanda_stats

        oq = cls._oanda_quote()
        if oq:
            cls._cache_price = oq["price"]
            cls._cache_oanda_stats = oq
            cls._cache_ts = now
            cls.last_source = "OANDA_API"
            return oq

        cls.last_source = "TRADINGVIEW_SCANNER+PAXG_CANDLES"
        try:
            if now < cls._tv_down_until:
                raise _Backoff()
            req = urllib.request.Request(
                "https://scanner.tradingview.com/global/scan",
                data=json.dumps({
                    "symbols": {"tickers": ["OANDA:XAUUSD", "BINANCE:PAXGUSDT"]},
                    "columns": ["close", "open", "high", "low"]
                }).encode("utf-8"),
                headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}
            )
            with urllib.request.urlopen(req, timeout=4.0) as resp:
                payload = json.loads(resp.read().decode("utf-8"))

            oanda_row = None
            paxg_row = None
            for item in payload.get("data", []):
                if item.get("s") == "OANDA:XAUUSD":
                    oanda_row = item.get("d", [])
                elif item.get("s") == "BINANCE:PAXGUSDT":
                    paxg_row = item.get("d", [])

            if oanda_row and len(oanda_row) >= 4 and oanda_row[0]:
                oanda_price = float(oanda_row[0])
                oanda_hi = float(oanda_row[2]) if oanda_row[2] else oanda_price
                oanda_lo = float(oanda_row[3]) if oanda_row[3] else oanda_price
                paxg_price = float(paxg_row[0]) if (paxg_row and paxg_row[0]) else oanda_price
                paxg_hi = float(paxg_row[2]) if (paxg_row and len(paxg_row) >= 4 and paxg_row[2]) else paxg_price
                paxg_lo = float(paxg_row[3]) if (paxg_row and len(paxg_row) >= 4 and paxg_row[3]) else paxg_price

                # Use stable daily high/low midpoint offset so historical candle ranges don't jitter on fast ticks
                oanda_mid = (oanda_hi + oanda_lo) / 2.0
                paxg_mid = (paxg_hi + paxg_lo) / 2.0
                spread_offset = round(oanda_mid - paxg_mid, 2) if (oanda_hi != oanda_lo and paxg_hi != paxg_lo) else round(oanda_price - paxg_price, 2)

                cls._cache_price = round(oanda_price, 2)
                cls._cache_oanda_stats = {
                    "price": round(oanda_price, 2),
                    "open": round(float(oanda_row[1]), 2),
                    "high": round(oanda_hi, 2),
                    "low": round(oanda_lo, 2),
                    "spread_offset": spread_offset,
                }
                cls._cache_ts = now
                return cls._cache_oanda_stats
        except _Backoff:
            pass
        except Exception as e:
            logger.warning(f"Live OANDA quote fetch failed: {e}")
            cls._tv_down_until = now + 10.0  # back off (e.g. HTTP 429) and use the Binance backup meanwhile

        # Dynamic live backup from Binance PAXGUSDT if TradingView briefly throttles
        try:
            req_bk = urllib.request.Request(
                "https://api.binance.com/api/v3/ticker/24hr?symbol=PAXGUSDT",
                headers={"User-Agent": "Mozilla/5.0"}
            )
            with urllib.request.urlopen(req_bk, timeout=3.0) as resp_bk:
                bk = json.loads(resp_bk.read().decode("utf-8"))
            off = float(cls._cache_oanda_stats.get("spread_offset", 0.0)) if cls._cache_oanda_stats else 0.0
            px = round(float(bk["lastPrice"]) + off, 2)
            cls.last_source = "BINANCE_PAXG_BACKUP"
            cls._cache_price = px
            cls._cache_oanda_stats = {
                "price": px,
                "open": round(float(bk.get("openPrice", px)) + off, 2),
                "high": round(float(bk.get("highPrice", px)) + off, 2),
                "low": round(float(bk.get("lowPrice", px)) + off, 2),
                "spread_offset": off,
            }
            cls._cache_ts = now
            return cls._cache_oanda_stats
        except Exception:
            pass

        return {
            "price": cls._cache_price,
            "open": cls._cache_price,
            "high": cls._cache_price,
            "low": cls._cache_price,
            "spread_offset": 0.0,
        }

    @classmethod
    def get_live_price(cls) -> float:
        return cls.get_live_oanda_quote()["price"]

    _FETCH_MIN = 150      # one fetch per timeframe serves every caller (they slice what they need)
    _CANDLE_TTL = 6.0

    @classmethod
    def get_intraday_candles(cls, interval: str = "5m", limit: int = 30) -> List[Dict[str, float]]:
        now = time.time()
        cached_fallback: List[Dict[str, float]] = []
        hit = cls._klines_cache.get(interval)
        if hit:
            ts, cached = hit
            cached_fallback = cached
            if (now - ts) < cls._CANDLE_TTL and len(cached) >= limit:
                return cached[-limit:]

        fetch_limit = max(limit, cls._FETCH_MIN)
        oc = cls._oanda_candles(interval, fetch_limit)
        if oc:
            cls._klines_cache[interval] = (now, oc)
            return oc[-limit:]

        offset = cls.get_live_oanda_quote().get("spread_offset", 0.0)
        try:
            url = f"https://api.binance.com/api/v3/klines?symbol=PAXGUSDT&interval={interval}&limit={min(fetch_limit, 1000)}"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=4.0) as resp:
                raw = json.loads(resp.read().decode("utf-8"))

            candles: List[Dict[str, float]] = []
            for k in raw:
                candles.append({
                    "time_ms": int(k[0]),
                    "open": round(float(k[1]) + offset, 2),
                    "high": round(float(k[2]) + offset, 2),
                    "low": round(float(k[3]) + offset, 2),
                    "close": round(float(k[4]) + offset, 2),
                    "volume": float(k[5]),
                })
            cls._klines_cache[interval] = (now, candles)
            return candles[-limit:]
        except Exception as e:
            logger.warning(f"Intraday klines fetch failed: {e}")
            return cached_fallback[-limit:]

live_market = LiveMarketService()
