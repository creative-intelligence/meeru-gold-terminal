import urllib.request
import json
import time
import logging
import threading
from typing import Dict, List, Any, Tuple

logger = logging.getLogger(__name__)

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

    @classmethod
    def get_live_oanda_quote(cls) -> Dict[str, float]:
        now = time.time()
        if cls._cache_oanda_stats and (now - cls._cache_ts) < 0.5:
            return cls._cache_oanda_stats

        with cls._quote_lock:
            now = time.time()
            if cls._cache_oanda_stats and (now - cls._cache_ts) < 0.5:
                return cls._cache_oanda_stats

        try:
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
        except Exception as e:
            logger.warning(f"Live OANDA quote fetch failed: {e}")

        if cls._cache_oanda_stats:
            return cls._cache_oanda_stats

        # Dynamic live backup from Binance PAXGUSDT if TradingView briefly throttles
        try:
            req_bk = urllib.request.Request(
                "https://api.binance.com/api/v3/ticker/24hr?symbol=PAXGUSDT",
                headers={"User-Agent": "Mozilla/5.0"}
            )
            with urllib.request.urlopen(req_bk, timeout=3.0) as resp_bk:
                bk = json.loads(resp_bk.read().decode("utf-8"))
            px = round(float(bk["lastPrice"]), 2)
            cls._cache_price = px
            cls._cache_oanda_stats = {
                "price": px,
                "open": round(float(bk.get("openPrice", px)), 2),
                "high": round(float(bk.get("highPrice", px)), 2),
                "low": round(float(bk.get("lowPrice", px)), 2),
                "spread_offset": 0.0,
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

    @classmethod
    def get_intraday_candles(cls, interval: str = "5m", limit: int = 30) -> List[Dict[str, float]]:
        now = time.time()
        cache_key = f"{interval}_{limit}"
        cached_fallback: List[Dict[str, float]] = []
        if cache_key in cls._klines_cache:
            ts, cached = cls._klines_cache[cache_key]
            cached_fallback = cached
            if (now - ts) < 6.0:
                return cached

        with cls._klines_lock:
            now = time.time()
            if cache_key in cls._klines_cache:
                ts, cached = cls._klines_cache[cache_key]
                cached_fallback = cached
                if (now - ts) < 6.0:
                    return cached

            quote = cls.get_live_oanda_quote()
            offset = quote.get("spread_offset", 0.0)

        try:
            url = f"https://api.binance.com/api/v3/klines?symbol=PAXGUSDT&interval={interval}&limit={limit}"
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
            cls._klines_cache[cache_key] = (now, candles)
            return candles
        except Exception as e:
            logger.warning(f"Intraday klines fetch failed: {e}")
            return cached_fallback

live_market = LiveMarketService()
