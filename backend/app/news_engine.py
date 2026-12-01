import datetime
from typing import List, Dict, Any
import httpx
import json
import os
from pydantic import BaseModel

class NewsEvent(BaseModel):
    id: str
    title: str
    currency: str
    impact: str  # "HIGH", "MEDIUM", "LOW"
    forecast: str = ""
    previous: str = ""
    actual: str = ""
    date_str: str
    time_est: str
    time_pkt: str
    is_active_lockout: bool = False
    lockout_window: str = ""
    minutes_until: int = 0
    is_today: bool = False

class NewsStatus(BaseModel):
    is_lockout_active: bool
    is_caution_active: bool = False
    folder_state: str = "GOOD_TO_GO"  # "RED_FOLDER_NO_TRADING", "ORANGE_FOLDER_NO_TRADING", "GOOD_TO_GO"
    folder_color: str = "GREEN"       # "RED", "ORANGE", "GREEN"
    meiraj_rule_verdict: str = "GOOD TO GO: Koi USD Red/Orange News nahi hy. Safe to trade!"
    current_time_pkt: str
    lockout_reason: str
    risk_multiplier: float = 1.0
    next_high_impact_event: Dict[str, Any] | None = None
    today_events: List[NewsEvent] = []
    upcoming_events: List[NewsEvent] = []
    economic_sentiment: str
    forex_factory_url: str = "https://www.forexfactory.com/calendar"

class NewsEngine:
    """
    Live ForexFactory USD Economic Calendar Firewall.
    Enforces User & Meiraj Rule:
    - Whenever USD RED (High) OR ORANGE (Medium) news time is active (-30m before to +15m after):
      -> NEWS TIME • NO TRADING! (Absolute Lockout).
    """

    def __init__(self):
        self._cached_data = None
        self._last_fetch_time = None
        self._cache_duration_minutes = 5

    @staticmethod
    def get_current_time_pkt() -> datetime.datetime:
        tz = datetime.timezone(datetime.timedelta(hours=5))
        return datetime.datetime.now(tz)

    async def _get_raw_events(self) -> List[dict]:
        now = datetime.datetime.now()
        if self._cached_data and self._last_fetch_time and (now - self._last_fetch_time).total_seconds() < (self._cache_duration_minutes * 60):
            return self._cached_data

        try:
            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get("https://nfs.faireconomy.media/ff_calendar_thisweek.json", headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, list) and len(data) > 0:
                        self._cached_data = data
                        self._last_fetch_time = now
                        # Keep local & frontend public caches fresh
                        for p in [
                            os.path.join(os.path.dirname(__file__), "forexfactory_cache.json"),
                            os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend/public/forexfactory_cache.json")),
                        ]:
                            try:
                                os.makedirs(os.path.dirname(p), exist_ok=True)
                                with open(p, "w", encoding="utf-8") as cf:
                                    json.dump(data, cf)
                            except Exception:
                                pass
                        return data
        except Exception:
            pass

        cache_path = os.path.join(os.path.dirname(__file__), "forexfactory_cache.json")
        if os.path.exists(cache_path):
            try:
                with open(cache_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self._cached_data = data
                    self._last_fetch_time = now
                    return data
            except Exception:
                pass

        return []

    async def fetch_calendar(self) -> NewsStatus:
        now_pkt = self.get_current_time_pkt()
        today_date_str = now_pkt.strftime("%Y-%m-%d")

        raw_data = await self._get_raw_events()
        today_events: List[NewsEvent] = []
        upcoming_events: List[NewsEvent] = []
        is_red_lockout = False
        is_orange_lockout = False
        lockout_reason = "No USD Red or Orange news in danger window. Safe to trade."
        next_event = None
        min_minutes_until = 999999

        for idx, item in enumerate(raw_data):
            curr = str(item.get("country", "")).upper()
            if curr != "USD":
                continue

            raw_impact = str(item.get("impact", "")).upper()
            title = str(item.get("title", ""))

            # Authentic ForexFactory impact classification
            if raw_impact == "HIGH" or any(k in title.lower() for k in ["non-farm", "nfp", "cpi", "fomc", "interest rate", "powell"]):
                assigned_impact = "HIGH"
            elif raw_impact == "MEDIUM":
                assigned_impact = "MEDIUM"
            else:
                assigned_impact = "LOW"

            time_str = item.get("date", "")
            try:
                event_dt = datetime.datetime.fromisoformat(time_str)
                event_pkt = event_dt.astimezone(datetime.timezone(datetime.timedelta(hours=5)))

                diff_sec = (event_pkt - now_pkt).total_seconds()
                diff_min = int(diff_sec / 60)

                lockout_start = (event_pkt - datetime.timedelta(minutes=30)).strftime("%I:%M %p")
                lockout_end = (event_pkt + datetime.timedelta(minutes=15)).strftime("%I:%M %p PKT")
                lockout_win_str = f"{lockout_start} - {lockout_end}"

                # Lockout active for BOTH RED (HIGH) and ORANGE (MEDIUM) USD events (-30m before to +15m after)
                active_lock = False
                if assigned_impact in ["HIGH", "MEDIUM"] and (-15 <= diff_min <= 30):
                    active_lock = True
                    if assigned_impact == "HIGH":
                        is_red_lockout = True
                        badge_txt = "🔴 RED USD NEWS"
                    else:
                        is_orange_lockout = True
                        badge_txt = "🟠 ORANGE USD NEWS"
                    timing_txt = f"{diff_min}m before" if diff_min > 0 else ("LIVE NOW" if diff_min == 0 else f"{abs(diff_min)}m post")
                    lockout_reason = f"🚨 NEWS TIME • NO TRADING! {badge_txt}: '{title}' ({timing_txt} • Window: {lockout_win_str})"

                if diff_min >= -15 and diff_min < min_minutes_until and assigned_impact in ["HIGH", "MEDIUM"]:
                    min_minutes_until = diff_min
                    next_event = {
                        "title": title,
                        "time_pkt": event_pkt.strftime("%I:%M %p PKT"),
                        "date_str": event_pkt.strftime("%a %d %b"),
                        "minutes_until": max(diff_min, 0),
                        "impact": assigned_impact,
                        "lockout_window": lockout_win_str
                    }

                is_event_today = (event_pkt.strftime("%Y-%m-%d") == today_date_str)

                event_obj = NewsEvent(
                    id=f"ff_usd_{idx}",
                    title=title,
                    currency="USD",
                    impact=assigned_impact,
                    forecast=str(item.get("forecast") or "--"),
                    previous=str(item.get("previous") or "--"),
                    actual=str(item.get("actual") or "--"),
                    date_str=event_pkt.strftime("%a %d %b"),
                    time_est=event_dt.strftime("%I:%M %p EST"),
                    time_pkt=event_pkt.strftime("%I:%M %p PKT"),
                    is_active_lockout=active_lock,
                    lockout_window=lockout_win_str,
                    minutes_until=diff_min,
                    is_today=is_event_today
                )

                if is_event_today:
                    today_events.append(event_obj)
                elif diff_min > 0:
                    upcoming_events.append(event_obj)
            except Exception:
                continue

        upcoming_events.sort(key=lambda x: x.minutes_until)
        # Put HIGH/MEDIUM events first in today's schedule
        impact_rank = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
        today_events.sort(key=lambda x: (impact_rank.get(x.impact, 3), x.minutes_until))

        is_lockout = is_red_lockout or is_orange_lockout

        if is_red_lockout:
            folder_state = "RED_FOLDER_NO_TRADING"
            folder_color = "RED"
            meiraj_verdict = "NEWS TIME • NO TRADING! High-impact 🔴 Red USD news window active."
            risk_mult = 0.0
            sentiment = "RED_NEWS_NO_TRADING"
        elif is_orange_lockout:
            folder_state = "ORANGE_FOLDER_NO_TRADING"
            folder_color = "ORANGE"
            meiraj_verdict = "NEWS TIME • NO TRADING! Medium-impact 🟠 Orange USD news window active."
            risk_mult = 0.0
            sentiment = "ORANGE_NEWS_NO_TRADING"
        else:
            folder_state = "GOOD_TO_GO"
            folder_color = "GREEN"
            meiraj_verdict = "GOOD TO GO: Abhi koi USD Red/Orange news time nahi hai. Safe to trade!"
            risk_mult = 1.0
            sentiment = "SAFE_MARKET_CONDITIONS"

        return NewsStatus(
            is_lockout_active=is_lockout,
            is_caution_active=is_orange_lockout,
            folder_state=folder_state,
            folder_color=folder_color,
            meiraj_rule_verdict=meiraj_verdict,
            risk_multiplier=risk_mult,
            current_time_pkt=now_pkt.strftime("%a %d %b • %I:%M:%S %p PKT"),
            lockout_reason=lockout_reason,
            next_high_impact_event=next_event,
            today_events=today_events,
            upcoming_events=upcoming_events,
            economic_sentiment=sentiment,
            forex_factory_url="https://www.forexfactory.com/calendar"
        )

news_engine = NewsEngine()
