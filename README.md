# meeru-gold-terminal

Real-time autonomous **OANDA:XAUUSD** institutional trading terminal built on FastAPI + React/Vite + Tailwind.

## Key Features
- **Live Price & MTF Structure**: Synced `OANDA:XAUUSD` price feed, daily dynamic High→Low sorted ranges (`4H`, `1H`, `30M/15M/5M` shared + conditional `5M Internal Box`).
- **5-Timeframe MSS Bias (`4H | 1H | 30M | 15M | 5M`)**: Real-time structural alignment ensuring zero counter-trend trades.
- **USD News Firewall (`Red & Orange`)**: Dynamic Forex Factory feed freezing trading `-30m` before through `+15m` after High (Red) & Medium (Orange) USD releases (`NEWS TIME • NO TRADING`).
- **Single-Service Railway Deploy**: Multi-stage `Dockerfile` + `railway.json` serving both React SPA and FastAPI endpoints on `$PORT`.
