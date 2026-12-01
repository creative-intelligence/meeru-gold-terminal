---
title: Meeru Gold Terminal
emoji: ⚡
colorFrom: yellow
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# meeru-gold-terminal

Real-time autonomous **OANDA:XAUUSD** institutional trading terminal built on FastAPI + React/Vite + Tailwind.

## Key Features
- **Live Price & MTF Structure**: Synced `OANDA:XAUUSD` price feed, daily dynamic High→Low sorted ranges (`4H`, `1H`, `30M/15M/5M` shared + conditional `5M Internal Box`).
- **Deep Chart Key Levels**: Unmitigated `4H` Order Blocks (Supply/Demand) and multi-touch `4H/1H` Major Support, Resistance & S/R Flip pivots.
- **5-Timeframe MSS Bias (`4H | 1H | 30M | 15M | 5M`)**: Real-time structural alignment ensuring zero counter-trend trades.
- **USD News Firewall (`Red & Orange`)**: Dynamic Forex Factory feed freezing trading `-30m` before through `+15m` after High (Red) & Medium (Orange) USD releases (`NEWS TIME • NO TRADING`).
- **Single-Service Docker Deploy**: Multi-stage `Dockerfile` configured for **Hugging Face Spaces** (`app_port: 7860`) and standard Docker hosts (`$PORT`).
