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
    BREAK_EVEN_PIPS: float = 30.0 # +30 pips triggers iron BE lock
    TP1_PIPS: float = 50.0 # Standard TP1
    TP2_PIPS: float = 120.0 # Standard TP2
    SL_BUFFER_PIPS: float = 18.0 # Buffer beyond liquidity swing peak
    
    # News Firewall
    NEWS_LOCKOUT_PRE_MINUTES: int = 30
    NEWS_LOCKOUT_POST_MINUTES: int = 15
    
    # Telegram Notifications (Optional - configured via env)
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_CHAT_ID: str = os.getenv("TELEGRAM_CHAT_ID", "")
    
settings = Settings()
