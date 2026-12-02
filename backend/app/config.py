import os
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

class Settings(BaseModel):
    APP_NAME: str = "MEERU GOLD TERMINAL"
    VERSION: str = "2.0.0"
    DEFAULT_SYMBOL: str = "OANDA:XAUUSD"
    YAHOO_SYMBOL: str = "GC=F" # Gold Futures proxy / live feeds
    TIMEZONE: str = "Asia/Karachi" # UTC+5 / PKT
    
    # Meiraj Risk & Execution Rules
    STANDARD_LOT: float = 0.01 # $0.10 per pip
    HALF_RISK_LOT: float = 0.005 # $0.05 per pip
    BREAK_EVEN_PIPS: float = 50.0 # Meraj: at +50 pips move SL to entry (avoids premature 30p noise BE)
    TP1_PIPS: float = 50.0 # Standard TP1
    TP2_PIPS: float = 120.0 # Standard TP2
    SL_BUFFER_PIPS: float = 18.0 # Buffer beyond liquidity swing peak
    
    # News Firewall
    NEWS_LOCKOUT_PRE_MINUTES: int = 30
    NEWS_LOCKOUT_POST_MINUTES: int = 15
    
    # Meraj psychology / discipline guard (all overridable via environment variables)
    MAX_TRADES_PER_DAY: int = int(os.getenv("MAX_TRADES_PER_DAY", "999"))   # no daily cap: every valid Meraj setup is reported; entries still need full confluence
    MAX_WINS_PER_DAY: int = int(os.getenv("MAX_WINS_PER_DAY", "999"))            # "stop after 1-2 TP hits in a day"
    MAX_LOSSES_PER_DAY: int = int(os.getenv("MAX_LOSSES_PER_DAY", "999"))        # daily loss limit
    COOLDOWN_AFTER_LOSS_MIN: int = int(os.getenv("COOLDOWN_AFTER_LOSS_MIN", "0"))   # no revenge trading
    COOLDOWN_BETWEEN_TRADES_MIN: int = int(os.getenv("COOLDOWN_BETWEEN_TRADES_MIN", "0"))
    BEGINNER_TRADE_COUNT: int = 40      # first 40 trades never above 0.01 lot
    MIN_GRADE: str = os.getenv("MIN_GRADE", "B")   # "A_PLUS" | "A" | "B": lowest setup grade that may be published
    SL_ATR_MIN: float = float(os.getenv("SL_ATR_MIN", "0"))   # minimum stop distance as a multiple of 15m ATR (0 = off)
    REQUIRE_FACTORS: str = os.getenv("REQUIRE_FACTORS", "")     # comma list of confluence factors that must be present
    DISABLED_MODES: str = os.getenv("DISABLED_MODES", "")       # comma list of trade_mode tags to skip
    CONFIRM_15M: bool = os.getenv("CONFIRM_15M", "1") in ("1", "true", "yes")   # Meraj safest entry: the last closed 15m candle must also confirm
    RANGE_V2: bool = os.getenv("RANGE_V2", "1") in ("1", "true", "yes")   # literal Meraj range-trading entries (meraj_range.py)
    RANGE_WIDE: bool = os.getenv("RANGE_WIDE", "0") in ("1", "true", "yes")       # range drawn slightly wider (30m/1H close tolerance 25%)
    RANGE_INTERNAL: bool = os.getenv("RANGE_INTERNAL", "1") in ("1", "true", "yes")   # also trade small internal 5m/15m ranges
    WICK_LEVELS: bool = os.getenv("WICK_LEVELS", "1") in ("1", "true", "yes")   # prior 1H wick highs/lows used as reaction levels
    LOW_BREAK_15M: bool = os.getenv("LOW_BREAK_15M", "1") in ("1", "true", "yes")   # Meraj: the last 15m swing low/high must break before the edge entry
    WICK_SL: bool = os.getenv("WICK_SL", "1") in ("1", "true", "yes")   # Meraj: SL beyond the highest/lowest range wick (64 x 15m)
    EDGE_TIGHT: bool = os.getenv("EDGE_TIGHT", "1") in ("1", "true", "yes")   # edge = within 6% of the range boundary (Meraj), not 28%/72%
    SL_BUFFER: float = float(os.getenv("SL_BUFFER", "0.3"))   # price units beyond the sweep wick (0.3 = 3 pips)
    SL_MAX_PIPS: float = float(os.getenv("SL_MAX_PIPS", "150"))   # Meraj-sized stop: if the wick stop is further than this, no trade
    RANGE_POI: bool = os.getenv("RANGE_POI", "1") in ("1", "true", "yes")         # range edge must sit on a 1H/4H POI/OB/HTF level
    MIN_RR: float = float(os.getenv("MIN_RR", "1.5"))
    MIN_SCORE: int = int(os.getenv("MIN_SCORE", "8"))   # high-confluence gate (PF 1.66, all sessions positive)
    ALLOWED_SESSIONS: str = os.getenv("ALLOWED_SESSIONS", "ALL")   # 24/5 real-time sessions (Asian Grade B filtered, Off-KZ 4H A+ only)
    FRIDAY_LAST_ENTRY_PKT_HOUR: int = int(os.getenv("FRIDAY_LAST_ENTRY_PKT_HOUR", "22"))

    # Security / access (empty = open, e.g. local development)
    ADMIN_TOKEN: str = os.getenv("ADMIN_TOKEN", "")
    WEBHOOK_SECRET: str = os.getenv("WEBHOOK_SECRET", "")
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", "")   # comma separated; empty = same-origin only
    RATE_LIMIT_PER_MIN: int = int(os.getenv("RATE_LIMIT_PER_MIN", "120"))

    # Telegram Notifications (Optional - configured via env)
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_CHAT_ID: str = os.getenv("TELEGRAM_CHAT_ID", "")
    
settings = Settings()
