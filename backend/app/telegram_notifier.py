import httpx
from .config import settings

class TelegramNotifier:
    """
    Instant Mobile Trade Alerts via Telegram Bot.
    Pushes 7-Gate Verified Signals, News Lockout Warnings, and Break-Even shifts.
    """

    @staticmethod
    async def send_alert(message: str) -> bool:
        if not settings.TELEGRAM_BOT_TOKEN or not settings.TELEGRAM_CHAT_ID:
            # Not configured, silently ignore or log
            return False
            
        url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
        payload = {
            "chat_id": settings.TELEGRAM_CHAT_ID,
            "text": message,
            "parse_mode": "HTML"
        }
        
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.post(url, json=payload)
                return resp.status_code == 200
        except Exception:
            return False

    @staticmethod
    async def send_trade_signal(signal: dict) -> bool:
        msg = (
            f"🚨 <b>MEIRAJ INSTITUTIONAL GOLD SIGNAL</b> 🚨\n\n"
            f"<b>Direction:</b> {signal['direction']} ({signal['setup_name']})\n"
            f"<b>Symbol:</b> {signal['symbol']}\n"
            f"📍 <b>Entry Price:</b> {signal['entry_price']}\n"
            f"🛑 <b>Stop Loss:</b> {signal['stop_loss']} ({signal['risk_pips']} pips)\n"
            f"🛡️ <b>Break-Even Trigger:</b> {signal['break_even_trigger']} (+30 pips)\n"
            f"🎯 <b>Take Profit 1:</b> {signal['tp1_price']} (+{signal['reward_tp1_pips']} pips -> 50% Bank)\n"
            f"🎯 <b>Take Profit 2:</b> {signal['tp2_price']} (+{signal['reward_tp2_pips']} pips -> Runner)\n"
            f"⚖️ <b>Risk:Reward:</b> {signal['risk_reward_ratio']}\n\n"
            f"✅ <i>All 7 Meiraj Gates Verified Deterministically.</i>"
        )
        return await TelegramNotifier.send_alert(msg)

telegram_notifier = TelegramNotifier()
