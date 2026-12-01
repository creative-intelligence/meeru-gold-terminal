# MEERU GOLD TERMINAL - TradingView Full Dashboard Chrome Extension

Complete Institutional Cockpit Dashboard for TradingView (`https://www.tradingview.com/chart/*`).
Integrated with Meiraj Gold Terminal Local Backend (`http://localhost:8080`) & Web App (`http://localhost:5173`).

## Key Features:
1. **Autonomous Live Trade Scanner (No button click required!):**
   - Automatically detects whether a **SHORT** or **LONG** setup is forming according to the Meiraj SMC Strategy.
   - Shows live radar with exact specifications:
     - Direction: `🔴 SHORT (SELL)` / `🟢 LONG (BUY)`
     - Point A Entry: `3,640.50 USD`
     - Stop Loss: `3,646.50 USD` (60.0 pips)
     - Mandatory +30p BE Lock Trigger: `3,637.50 USD`
     - Point B Target: `3,616.15 USD` (+243.5 pips)
     - Risk/Reward Ratio: `1 : 4.06`
     - Recommended Sizing: `0.005 Micro Lot`
   - **1-Click Arm in TradingView:** Arms TradingView's native Short Position tool with 1 click!

2. **Native TradingView Tools Automator & Range Marker:**
   - **Horizontal Line Tool (`Alt + H`):**
     - 🔴 Red Lines for HTF (4H: 3,704.50, 1H: 3,661.10, 1H SSL: 3,616.15, 4H Low: 3,608.60).
     - ⚪ White Lines for LTF (30M/15M/5M: 3,646.35, 3,625.00).
     - Clicking any level directly activates TradingView's `Alt + H` tool!
   - **Short / Long Position Tool (Screenshots 6/7/8/9):**
     - Direct button to select TradingView's native Short/Long forecasting tool on the left toolbar.
   - **1-Click Master Auto-Mark Engine:**
     - Directly opens Pine Editor on the right toolbar, injects code into Monaco Editor, and clicks "Add to chart"!

3. **Forex Factory News Firewall & USD Economic Calendar:**
   - Live High-Impact Red Brief freeze & Orange Caution filter.

4. **Institutional Clocks:**
   - PKT live millisecond clock + M5 candle close countdown + EST session clock.

5. **Docking & Window Modes:**
   - 📌 Right Dock • 📌 Left Dock • 🪟 Floating Card • ⚡ Minimized Pill • ↔️ Resizable Width.

## How to Install / Reload in Chrome:
1. Open Chrome and go to: `chrome://extensions/`
2. Enable **Developer mode** (top-right).
3. Click **Reload (🔄)** on the MEERU GOLD TERMINAL card (or click **Load unpacked** and select `D:\Meeru Trades\meiraj_gold_terminal\tradingview_extension`).
4. Open `https://www.tradingview.com/chart/` and press `F5`.
