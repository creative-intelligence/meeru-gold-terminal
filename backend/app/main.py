from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import asyncio
import json
import logging

from .config import settings
from .live_market import live_market
from .news_engine import news_engine
from .htf_engine import htf_engine
from .smc_engine import smc_engine
from .liquidity_engine import liquidity_engine
from .range_engine import range_engine
from .strategy_engine import strategy_engine
from .confirmation_engine import CandleData
from .gate_validator import gate_validator
from .trade_manager import trade_manager, ActiveTrade
from .telegram_notifier import telegram_notifier

logger = logging.getLogger(__name__)
_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_FRONTEND_DIST = _PROJECT_ROOT / "frontend" / "dist"
if not _FRONTEND_DIST.exists():
    # Fallback when backend/app lives directly under /app/app
    _FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


async def autonomous_trade_monitor_loop():
    """Continuously monitors live OANDA:XAUUSD ticks & Meiraj setups every 15s until 50 trades complete."""
    while True:
        try:
            eval_result = await strategy_engine.evaluate_live_setup()
            live_price = eval_result["setup"]["current_price"]

            if trade_manager.active_trades:
                trade_manager.update_price(trade_manager.active_trades[0], live_price)
            elif len(trade_manager.trade_history) < 50:
                trade_manager.open_from_strategy_eval(eval_result)
        except Exception as e:
            logger.error(f"Autonomous monitor loop error: {e}")
        await asyncio.sleep(15.0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    monitor_task = asyncio.create_task(autonomous_trade_monitor_loop())
    yield
    monitor_task.cancel()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="Deterministic Meiraj Institutional Gold Trading Operating System",
    lifespan=lifespan,
)

# Enable CORS for local and web deployment
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ValidateRequest(BaseModel):
    current_price: Optional[float] = None
    candle: Optional[CandleData] = None


@app.get("/api/health")
def health_check():
    return {
        "system": settings.APP_NAME,
        "version": settings.VERSION,
        "status": "ONLINE",
        "symbol": settings.DEFAULT_SYMBOL,
        "live_price": live_market.get_live_price(),
        "timezone": settings.TIMEZONE
    }


@app.get("/")
def read_root():
    index_file = _FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return health_check()


@app.get("/api/news")
async def get_news():
    """Fetch live economic calendar and high-impact lockout status"""
    return await news_engine.fetch_calendar()


@app.get("/api/htf")
def get_htf_matrix(price: Optional[float] = None):
    """Fetch Monthly, Weekly, Daily ranges, OBs, and 4H bias"""
    live_px = price if price is not None else live_market.get_live_price()
    return htf_engine.calculate_htf_matrix(current_price=live_px)


@app.get("/api/liquidity")
def get_liquidity(price: Optional[float] = None):
    """Fetch Buy-Side Liquidity (BSL) and Sell-Side Liquidity (SSL) pools"""
    live_px = price if price is not None else live_market.get_live_price()
    return liquidity_engine.map_liquidity(current_price=live_px)


@app.get("/api/smc")
def get_smc(price: Optional[float] = None):
    """Fetch Dealing Range and active institutional Order Blocks"""
    live_px = price if price is not None else live_market.get_live_price()
    htf = htf_engine.calculate_htf_matrix(live_px)
    dealing_range = smc_engine.calculate_dealing_range(htf.h4_last_swing_high, htf.h4_last_swing_low, live_px)
    pois = smc_engine.get_active_pois(live_px)
    return {
        "dealing_range": dealing_range,
        "points_of_interest": pois
    }


@app.get("/api/ranges")
def get_ranges(price: Optional[float] = None):
    """Fetch Meiraj HTF & LTF Candle-Body Dealing Ranges synced to live OANDA:XAUUSD"""
    live_px = price if price is not None else live_market.get_live_price()
    return range_engine.calculate_mtf_ranges(current_price=live_px)


@app.get("/api/strategy/scanner")
async def get_strategy_scanner(price: Optional[float] = None):
    """Real-time Autonomous Dynamic Strategy Scanner strictly following Meiraj SMC Rules"""
    return await strategy_engine.evaluate_live_setup(price_override=price)


@app.post("/api/validate")
async def validate_setup(req: ValidateRequest):
    """Run the 7-Gate Pre-Trade Verification Engine"""
    live_px = req.current_price if req.current_price is not None else live_market.get_live_price()
    candle = req.candle
    if candle is None:
        candles = live_market.get_intraday_candles("5m", limit=3)
        if candles and len(candles) >= 2:
            c = candles[-2]
            candle = CandleData(open=c["open"], high=c["high"], low=c["low"], close=c["close"], volume=c["volume"])
        else:
            candle = CandleData(open=live_px, high=live_px + 1.0, low=live_px - 1.0, close=live_px, volume=1.0)

    report = await gate_validator.validate_market(live_px, candle)
    if report.all_gates_passed and report.active_signal:
        await telegram_notifier.send_trade_signal(report.active_signal.dict())
    return report


@app.get("/api/active-trade")
def get_active_trade(price: Optional[float] = None):
    """Fetch active trade status with live OANDA:XAUUSD price and +30 Pip Break-Even tracker"""
    live_px = price if price is not None else live_market.get_live_price()
    if trade_manager.active_trades:
        trade = trade_manager.update_price(trade_manager.active_trades[0], live_px)
        return trade
    return {"status": "NO_ACTIVE_POSITION", "scanner_status": trade_manager.last_scan_status, "live_price": live_px}


@app.get("/api/journal/milestone")
def get_milestone_journal():
    """Fetch the 50-Trade Milestone Tracker and Execution History"""
    return trade_manager.get_milestone_stats()


@app.post("/api/webhook/tradingview")
async def tradingview_webhook(payload: dict):
    """Receive instant webhook alerts from TradingView or Pine Script indicator"""
    event_type = payload.get("event", "ALERT")
    msg = f"🔔 <b>TRADINGVIEW WEBHOOK:</b> {payload.get('message', str(payload))}"
    await telegram_notifier.send_alert(msg)
    return {"status": "RECEIVED", "event": event_type}


# WebSocket for real-time frontend streaming
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            live_px = live_market.get_live_price()
            news = await news_engine.fetch_calendar()
            htf = htf_engine.calculate_htf_matrix(live_px)
            data = {
                "timestamp_pkt": news.current_time_pkt,
                "live_price": live_px,
                "news_lockout": news.is_lockout_active,
                "h4_bias": htf.h4_trend,
                "massive_move_forecast": htf.massive_move_forecast
            }
            await websocket.send_text(json.dumps(data))
            await asyncio.sleep(1.0)
    except WebSocketDisconnect:
        pass


# Single-service SPA static hosting for Railway / Docker builds
if (_FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(_FRONTEND_DIST / "assets")), name="assets")


@app.get("/{full_path:path}")
def serve_spa_fallback(full_path: str):
    if full_path.startswith("api/") or full_path == "ws" or full_path.startswith("gradio"):
        raise HTTPException(status_code=404, detail="Not Found")
    candidate = (_FRONTEND_DIST / full_path).resolve()
    if _FRONTEND_DIST.exists() and str(candidate).startswith(str(_FRONTEND_DIST.resolve())) and candidate.is_file():
        return FileResponse(candidate)
    index_file = _FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    raise HTTPException(status_code=404, detail="Frontend bundle not found")
