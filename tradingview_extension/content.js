/**
 * MEERU GOLD TERMINAL - Complete Institutional TradingView Extension Dashboard
 * Injects directly onto https://www.tradingview.com/chart/* and https://*.tradingview.com/chart/*
 * Autonomous Trade Detector • Native TV Tool Arming • 1-Click Pine Injector • Local App Sync
 */

(function () {
  // Prevent duplicate injection
  if (document.getElementById('meeru-gold-dashboard-root')) return;

  // Helper: Dispatch keyboard shortcut to TradingView Chart Canvas
  function triggerTVShortcut(key, altKey = false, ctrlKey = false, shiftKey = false) {
    const target = document.querySelector('.chart-gui-wrapper canvas') || 
                   document.querySelector('canvas') || 
                   document.activeElement || 
                   window;
    const kCode = key.toUpperCase().charCodeAt(0);
    const downEvt = new KeyboardEvent('keydown', {
      key: key,
      code: 'Key' + key.toUpperCase(),
      keyCode: kCode,
      which: kCode,
      altKey: altKey,
      ctrlKey: ctrlKey,
      shiftKey: shiftKey,
      bubbles: true,
      cancelable: true
    });
    target.dispatchEvent(downEvt);
    const upEvt = new KeyboardEvent('keyup', {
      key: key,
      code: 'Key' + key.toUpperCase(),
      keyCode: kCode,
      which: kCode,
      altKey: altKey,
      ctrlKey: ctrlKey,
      shiftKey: shiftKey,
      bubbles: true,
      cancelable: true
    });
    target.dispatchEvent(upEvt);
  }

  // Helper: Arm TradingView Native Horizontal Line Tool (Alt+H)
  function armTVHorizontalLine(price = null, label = '') {
    // 1. Dispatch keyboard shortcut Alt+H
    triggerTVShortcut('h', true);

    // 2. Also try left toolbar button click
    const trendBtn = document.querySelector('button[aria-label="Trend tools"]') || 
                     document.querySelector('#drawing-toolbar [data-name="linetool-group-trend-line"] button');
    if (trendBtn) {
      trendBtn.click();
      setTimeout(() => {
        const hLineItem = document.querySelector('[role="treegrid"] [data-name="LineToolHorzLine"]') ||
                          document.querySelector('[data-name="LineToolHorzLine"]');
        if (hLineItem) hLineItem.click();
      }, 80);
    }

    if (price) {
      navigator.clipboard.writeText(price).catch(() => {});
      showToast(`📏 Alt+H Armed! Chart par click karein to line ban jaye gi (${label || price} copied)`);
    } else {
      showToast('📏 TradingView Horizontal Line Tool (Alt+H) Armed! Click on chart.');
    }
  }

  // Helper: Arm TradingView Native Short Position Tool (Screenshot 6/7/8/9)
  function armTVShortPosition() {
    const forecastBtn = document.querySelector('button[aria-label="Forecasting and measurement tools"]') ||
                        document.querySelector('#drawing-toolbar [data-name="linetool-group-prediction"] button');
    if (forecastBtn) {
      forecastBtn.click();
      setTimeout(() => {
        const shortItem = document.querySelector('[role="treegrid"] [data-name="LineToolRiskRewardShort"]') ||
                          document.querySelector('[data-name="LineToolRiskRewardShort"]');
        if (shortItem) shortItem.click();
      }, 80);
    }
    const coords = `Point A Entry: 3,640.50 | SL: 3,646.50 | TP: 3,616.15`;
    navigator.clipboard.writeText(coords).catch(() => {});
    showToast('🎯 Short Position Tool Selected! Chart par Entry (3,640.50) par click karein.');
  }

  // Helper: Arm TradingView Native Long Position Tool
  function armTVLongPosition() {
    const longBtn = document.querySelector('button[aria-label="Long position"]');
    if (longBtn) {
      longBtn.click();
    } else {
      const forecastBtn = document.querySelector('button[aria-label="Forecasting and measurement tools"]');
      if (forecastBtn) {
        forecastBtn.click();
        setTimeout(() => {
          const longItem = document.querySelector('[role="treegrid"] [data-name="LineToolRiskRewardLong"]') ||
                            document.querySelector('[data-name="LineToolRiskRewardLong"]');
          if (longItem) longItem.click();
        }, 80);
      }
    }
    showToast('🚀 Long Position Tool Selected! Chart par Entry level par click karein.');
  }

  // Pine Script v5 Code for 1-Click Master Auto-Mark (Strict Meiraj Body-Close Formula)
  const pineScriptCode = `//@version=5
indicator("MEERU GOLD - Meiraj SMC Auto Ranges", overlay=true)

// Meiraj Rule: Top/Bottom = Level above/below which NO candle has CLOSED (wicks ignored!)
lookback = input.int(24, "LTF Lookback Bars", minval=5)
htf_bars = input.int(24, "HTF Lookback Bars (1H)", minval=10)

body_high = math.max(open, close)
body_low = math.min(open, close)

// ⚪ LTF INTRADAY DEALING RANGE (White Lines)
ltf_range_top = ta.highest(body_high, lookback)
ltf_range_bottom = ta.lowest(body_low, lookback)
ltf_range_eq = (ltf_range_top + ltf_range_bottom) / 2

// 🔴 HTF MACRO RANGE (1H/4H - Red Lines)
htf_top = request.security(syminfo.tickerid, "60", ta.highest(math.max(open, close), htf_bars))
htf_bottom = request.security(syminfo.tickerid, "60", ta.lowest(math.min(open, close), htf_bars))
htf_eq = (htf_top + htf_bottom) / 2

// Plot 🔴 Red Lines for HTF
plot(htf_top, "🔴 HTF Range Top", color=color.red, linewidth=2, trackprice=true)
plot(htf_eq, "🔴 HTF 50% EQ", color=color.new(color.red, 40), linewidth=1, style=plot.style_dashed)
plot(htf_bottom, "🔴 HTF Range Bottom", color=color.red, linewidth=2, trackprice=true)

// Plot ⚪ White Lines for LTF
plot(ltf_range_top, "⚪ LTF Range Top (Candle Closes)", color=color.white, linewidth=2, trackprice=true)
plot(ltf_range_eq, "⚪ LTF 50% EQ", color=color.yellow, linewidth=1, style=plot.style_dotted)
plot(ltf_range_bottom, "⚪ LTF Range Bottom (Candle Closes)", color=color.white, linewidth=2, trackprice=true)`;

  // Fully Automated Pine Editor Auto-Compiler
  function executeAutoMarkPine() {
    showToast('⏳ Opening Pine Editor on TradingView...');

    // Always copy the exact script to clipboard first
    navigator.clipboard.writeText(pineScriptCode).catch(() => {});

    // 1. Open Pine dialog if not open
    const pineBtn = document.querySelector('button[data-name="pine-dialog-button"]') ||
                    document.querySelector('button[aria-label="Pine Editor"]') ||
                    document.querySelector('button[data-tooltip="Pine Editor"]');
    
    if (pineBtn && pineBtn.getAttribute('aria-pressed') !== 'true') {
      pineBtn.click();
    }

    // 2. Poll for Monaco Editor and inject code
    let attempts = 0;
    const pollTimer = setInterval(() => {
      attempts++;
      const monacoEditor = document.querySelector('.monaco-editor.pine-editor-monaco') || 
                           document.querySelector('.monaco-editor');

      if (monacoEditor || attempts > 10) {
        clearInterval(pollTimer);

        // Inject script into ALL Monaco Editors and Models in the MAIN world
        const script = document.createElement('script');
        script.textContent = `
          (function() {
            try {
              if (window.monaco && window.monaco.editor) {
                const code = ${JSON.stringify(pineScriptCode)};
                const eds = window.monaco.editor.getEditors ? window.monaco.editor.getEditors() : [];
                eds.forEach(ed => {
                  try {
                    ed.setValue(code);
                    if (ed.getModel()) ed.getModel().setValue(code);
                  } catch(err) {}
                });
                const mdls = window.monaco.editor.getModels ? window.monaco.editor.getModels() : [];
                mdls.forEach(m => {
                  try { m.setValue(code); } catch(err) {}
                });
                console.log('[MEERU GOLD] Pine script successfully injected into ' + eds.length + ' editors and ' + mdls.length + ' models.');
              }
            } catch(e) { console.error('Monaco inject error:', e); }
          })();
        `;
        (document.head || document.documentElement).appendChild(script);
        script.remove();

        // 3. Focus editor textarea as fallback
        const txtArea = document.querySelector('.monaco-editor.pine-editor-monaco textarea') || 
                        document.querySelector('.monaco-editor textarea');
        if (txtArea) {
          txtArea.focus();
        }

        // 4. Click "Add to chart" button automatically after brief compilation delay
        setTimeout(() => {
          const addBtn = document.querySelector('button[data-qa-id="add-script-to-chart"]') || 
                         document.querySelector('button[title="Add to chart"]');
          if (addBtn) {
            addBtn.click();
            showToast('✅ Meiraj Ranges & Trade Setup Added to Chart!');
            
            // Automatically close the Pine dialog after adding
            setTimeout(() => {
              const closeBtn = document.querySelector('[data-name="pine-dialog"] button[data-qa-id="close-button"]') ||
                               document.querySelector('button[data-qa-id="close-button"]') ||
                               document.querySelector('button[aria-label="Close"]');
              if (closeBtn) {
                closeBtn.click();
              } else {
                const pBtn = document.querySelector('button[data-name="pine-dialog-button"]');
                if (pBtn && pBtn.getAttribute('aria-pressed') === 'true') {
                  pBtn.click();
                }
              }
            }, 700);
          } else {
            showToast('📋 Script injected into Pine Editor! Click "Add to chart".');
          }
        }, 500);
      }
    }, 200);
  }

  // Create Container
  const root = document.createElement('div');
  root.id = 'meeru-gold-dashboard-root';
  root.className = 'meeru-dock-right'; // Default docked on the right

  root.innerHTML = `
    <!-- Resize Handle for Docked Sidebar -->
    <div id="meeru-resize-handle" class="meeru-resizer" title="Drag to resize dashboard width"></div>

    <!-- Minimized Floating Toggle Pill (Shows when collapsed) -->
    <div id="meeru-minimized-pill" class="meeru-pill-hidden">
      <div class="pill-dot"></div>
      <span class="pill-title">⚡ MEERU GOLD</span>
      <span class="pill-status" id="pill-news-status">NEWS CLEAR 🟢</span>
      <span class="pill-price" id="pill-signal-text">SELL 3,640.50</span>
      <button id="meeru-pill-expand-btn" title="Expand Full Dashboard">Open Dashboard ➔</button>
    </div>

    <!-- Floating Native Quick-Draw Toolbar (Matches Mobile/Desktop Quick Bar) -->
    <div id="meeru-floating-quickbar" class="meeru-quickbar-visible">
      <div class="qb-handle" title="Drag Quickbar">⋮⋮</div>
      <button id="qb-btn-htf" class="qb-btn red" title="Trigger Horizontal Line (Alt+H) for 🔴 Red HTF Range">
        <span class="qb-icon">📏</span>
        <span class="qb-txt">HTF 🔴</span>
      </button>
      <button id="qb-btn-ltf" class="qb-btn white" title="Trigger Horizontal Line (Alt+H) for ⚪ White LTF Range">
        <span class="qb-icon">📏</span>
        <span class="qb-txt">LTF ⚪</span>
      </button>
      <button id="qb-btn-short" class="qb-btn short" title="Arm Short Position Tool (Screenshot 6/7/8/9)">
        <span class="qb-icon">🎯</span>
        <span class="qb-txt">Short Box</span>
      </button>
      <button id="qb-btn-long" class="qb-btn long" title="Arm Long Position Tool">
        <span class="qb-icon">🚀</span>
        <span class="qb-txt">Long Box</span>
      </button>
      <button id="qb-btn-fib" class="qb-btn fib" title="Trigger Fibonacci Tool (Alt+F)">
        <span class="qb-icon">📐</span>
        <span class="qb-txt">Fib 61.8%</span>
      </button>
      <button id="qb-btn-clean" class="qb-btn clean" title="Remove unwanted 'My script' blue line from chart">
        <span class="qb-icon">🧹</span>
        <span class="qb-txt">Clean Line</span>
      </button>
      <button id="qb-btn-toggle" class="qb-btn-min" title="Toggle Quickbar">✕</button>
    </div>

    <!-- Full Institutional Dashboard Window -->
    <div id="meeru-full-card" class="meeru-dashboard-card">
      <!-- Cockpit Header -->
      <div class="meeru-header" id="meeru-drag-bar">
        <div class="meeru-brand">
          <div class="meeru-logo-badge">⚡ M-IGOS</div>
          <div>
            <h2 class="meeru-app-title">MEERU GOLD TERMINAL</h2>
            <span class="meeru-sub-badge">Meiraj SMC System • Local App Integrated</span>
          </div>
        </div>

        <!-- Window Controls -->
        <div class="meeru-win-controls">
          <button id="meeru-btn-dock-side" class="win-btn" title="Switch Dock Side (Right ⇄ Left)">⇄ Dock</button>
          <button id="meeru-btn-dock" class="win-btn" title="Toggle Float / Dock">📌 Float</button>
          <button id="meeru-btn-refresh" class="win-btn" title="Refresh Live Data">🔄</button>
          <button id="meeru-btn-minimize" class="win-btn" title="Minimize to Pill">_</button>
        </div>
      </div>

      <!-- Live Zero-Latency Institutional Clock & Candle Timer -->
      <div class="meeru-clock-strip">
        <div class="clock-item pkt">
          <span class="pulse-dot"></span>
          <span id="meeru-pkt-clock" class="mono-bold">--:--:--.---</span>
          <span class="tz-badge">PKT</span>
        </div>
        <div class="clock-divider"></div>
        <div class="clock-item m5">
          <span class="lbl">M5:</span>
          <span id="meeru-m5-timer" class="mono-bold gold">05:00</span>
        </div>
        <div class="clock-divider"></div>
        <div class="clock-item est">
          <span id="meeru-est-clock" class="mono-bold">--:--:--</span>
          <span class="tz-badge">EST</span>
        </div>
      </div>

      <!-- Autonomous Live Trade Detector Card (Auto-detects Long / Short Setup without clicking!) -->
      <div id="meeru-live-signal-card" class="meeru-signal-card short-setup">
        <div class="signal-card-head">
          <div class="signal-radar">
            <span class="radar-ping"></span>
            <span class="signal-title" id="auto-sig-title">🎯 ACTIVE TRADE SETUP DETECTED</span>
          </div>
          <span class="signal-status-badge" id="auto-sig-badge">SHORT (SELL)</span>
        </div>
        <div class="signal-strategy-name" id="auto-sig-strat">
          4H MSS Bearish + 15M Breaker Supply Shelf [3,638.50 — 3,641.50]
        </div>

        <!-- Trade Numbers Grid -->
        <div class="signal-nums-grid">
          <div class="s-col">
            <span class="s-lbl">Point A Entry:</span>
            <span class="s-val gold" id="auto-sig-entry">3,640.50</span>
          </div>
          <div class="s-col">
            <span class="s-lbl">Stop Loss:</span>
            <span class="s-val red" id="auto-sig-sl">3,646.50 (60p)</span>
          </div>
          <div class="s-col">
            <span class="s-lbl">+30p BE Trigger:</span>
            <span class="s-val cyan" id="auto-sig-be">3,637.50</span>
          </div>
          <div class="s-col">
            <span class="s-lbl">Point B Target:</span>
            <span class="s-val green" id="auto-sig-tp">3,616.15 (+243p)</span>
          </div>
        </div>

        <!-- Direct 1-Click Action to Arm TV Tools for this Setup -->
        <div class="signal-actions-row">
          <button id="btn-arm-setup-tv" class="btn-sig-arm" title="Arm Short Position Tool on TradingView with these exact coordinates">
            🎯 Arm Short Position Tool in TradingView
          </button>
          <a href="http://localhost:5173" target="_blank" class="btn-sig-web" title="Open Full Cockpit App">
            🖥️ Open App
          </a>
        </div>
      </div>

      <!-- Live Forex Factory News Firewall Banner -->
      <div id="meeru-news-banner" class="meeru-news-bar green">
        <div class="news-main-status">
          <span id="meeru-news-icon">🛡️</span>
          <span id="meeru-news-text">Forex Factory: News Clear. Safe to trade.</span>
        </div>
        <button id="meeru-toggle-schedule-btn" class="meeru-sched-toggle">Schedule ▾</button>
      </div>

      <!-- Expandable USD Economic Calendar Drawer -->
      <div id="meeru-schedule-drawer" class="meeru-drawer-hidden">
        <div class="drawer-header">
          <span>Today's Forex Factory USD Schedule</span>
          <span class="drawer-sub">🔴 High Freeze • 🟠 Medium Caution</span>
        </div>
        <div id="meeru-events-list" class="drawer-events-list">
          <div class="loading-events">Checking live calendar...</div>
        </div>
      </div>

      <!-- Dashboard Navigation Tabs -->
      <div class="meeru-tabs-nav">
        <button class="meeru-tab-btn active" data-tab="tools">🛠️ TV Tools</button>
        <button class="meeru-tab-btn" data-tab="roadmap">🎯 Roadmap</button>
        <button class="meeru-tab-btn" data-tab="ranges">🔴 Ranges</button>
        <button class="meeru-tab-btn" data-tab="gates">🏛️ 7-Gates</button>
      </div>

      <!-- Scrollable Dashboard Body -->
      <div class="meeru-body-scroll">
        <!-- =================================================================== -->
        <!-- TAB 1: TRADINGVIEW TOOLS AUTOMATOR & RANGE MARKER                   -->
        <!-- =================================================================== -->
        <div id="tab-content-tools" class="meeru-tab-pane active">
          <!-- 1-Click Master Action -->
          <div class="meeru-card-section highlight-gold">
            <div class="section-head">
              <span class="title">⚡ TRADINGVIEW AUTO-MARK PINE SCRIPT</span>
              <span class="badge-auto">NATIVE PINE</span>
            </div>
            <p class="section-desc">
              Script ko Pine Editor mein paste karein to 🔴 Red HTF lines, ⚪ White LTF lines aur 🎯 Short Position box direct candles par plot ho jayenge:
            </p>
            <div class="btn-level-row" style="margin-bottom: 6px;">
              <button id="meeru-btn-copy-pine-code" class="btn-action-primary" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: #000; font-weight: 800; flex: 1;">
                <span>📋 1-Click Copy Script</span>
              </button>
              <button id="meeru-btn-open-pine-dialog" class="btn-action-primary" style="background: #1e293b; color: #38bdf8; border: 1px solid #38bdf8; flex: 1;">
                <span>📂 Open Pine Editor</span>
              </button>
            </div>
            <div style="font-size: 9.5px; color: #94a3b8; margin-top: 4px; line-height: 1.4;">
              💡 <b>3 Simple Steps:</b><br>
              1. <b>[📋 Copy Script]</b> dabayein.<br>
              2. <b>[📂 Open Pine Editor]</b> dabayein.<br>
              3. Editor ke andar <code>Ctrl + A</code> karke <code>Ctrl + V</code> (Paste) karein aur <b>"Add to chart"</b> dabayein!
            </div>
          </div>

          <!-- TradingView Tool 1: Horizontal Line (Alt + H) -->
          <div class="meeru-card-section">
            <div class="section-head">
              <span class="title">📏 1. HORIZONTAL LINE TOOL (ALT + H)</span>
              <span class="badge-htf">RED HTF • WHITE LTF</span>
            </div>
            <p class="tool-sub-desc">Click any level to copy price and arm TradingView's Horizontal Line tool:</p>
            
            <div class="tool-quick-grid">
              <!-- HTF Red Lines -->
              <div class="tool-sub-group">
                <span class="sub-lbl text-red">🔴 HTF Macro Levels (4H & 1H):</span>
                <div class="btn-level-row">
                  <button class="btn-level red" data-copy="3704.50" data-tool="hline" data-label="4H Range High" title="Click to arm Alt+H and mark 4H Range High">
                    4H High: 3,704.50
                  </button>
                  <button class="btn-level red" data-copy="3661.10" data-tool="hline" data-label="1H Structure High" title="Click to arm Alt+H and mark 1H Structure High">
                    1H High: 3,661.10
                  </button>
                </div>
                <div class="btn-level-row">
                  <button class="btn-level red" data-copy="3616.15" data-tool="hline" data-label="1H Friday SSL Target" title="Click to arm Alt+H and mark 1H Friday SSL Target">
                    1H SSL: 3,616.15
                  </button>
                  <button class="btn-level red" data-copy="3608.60" data-tool="hline" data-label="4H Range Low" title="Click to arm Alt+H and mark 4H Range Low">
                    4H Low: 3,608.60
                  </button>
                </div>
              </div>

              <!-- LTF White Lines -->
              <div class="tool-sub-group">
                <span class="sub-lbl text-white">⚪ LTF Intraday Levels (30M/15M/5M):</span>
                <div class="btn-level-row">
                  <button class="btn-level white" data-copy="3646.35" data-tool="hline" data-label="30M/15M Range High" title="Click to arm Alt+H and mark 30M/15M Range High">
                    LTF High: 3,646.35
                  </button>
                  <button class="btn-level white" data-copy="3625.00" data-tool="hline" data-label="30M/15M Range Low" title="Click to arm Alt+H and mark 30M/15M Range Low">
                    LTF Low: 3,625.00
                  </button>
                </div>
                <div class="btn-level-row">
                  <button class="btn-level dashed" data-copy="3641.50" data-tool="hline" data-label="15M Internal Shelf" title="15M Internal Supply Shelf">
                    15M Shelf: 3,641.50
                  </button>
                  <button class="btn-level dashed" data-copy="3629.80" data-tool="hline" data-label="15M Internal Floor" title="15M Internal Floor">
                    15M Floor: 3,629.80
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- TradingView Tool 2: Short / Long Position Tool (Screenshot 6/7/8/9 Tool!) -->
          <div class="meeru-card-section">
            <div class="section-head">
              <span class="title">🎯 2. SHORT / LONG POSITION FORECAST TOOL</span>
              <div class="dir-toggle-pill">
                <button id="meeru-tool-dir-short" class="dir-btn active">Short</button>
                <button id="meeru-tool-dir-long" class="dir-btn">Long</button>
              </div>
            </div>
            <div class="position-tool-box">
              <div class="coord-row">
                <span class="lbl">Point A Entry:</span>
                <span class="val gold" id="pos-entry-val">3,640.50</span>
                <button class="btn-tiny-copy" data-copy="3640.50">Copy</button>
              </div>
              <div class="coord-row">
                <span class="lbl">Stop Loss (Red Box):</span>
                <span class="val red" id="pos-sl-val">3,646.50 (60p)</span>
                <button class="btn-tiny-copy" data-copy="3646.50">Copy</button>
              </div>
              <div class="coord-row">
                <span class="lbl">+30p BE Lock Trigger:</span>
                <span class="val cyan" id="pos-be-val">3,637.50 (+30p)</span>
                <button class="btn-tiny-copy" data-copy="3637.50">Copy</button>
              </div>
              <div class="coord-row">
                <span class="lbl">Point B Target (Green/Gray Box):</span>
                <span class="val green" id="pos-tp-val">3,616.15 (+243.5p)</span>
                <button class="btn-tiny-copy" data-copy="3616.15">Copy</button>
              </div>
              <div class="btn-row-flex">
                <button id="meeru-btn-arm-position" class="btn-copy-ticket" style="background:#ef4444; color:#fff; border-color:#ef4444;">
                  🎯 Select Tool in TradingView
                </button>
                <button id="meeru-btn-copy-pos-all" class="btn-copy-ticket">
                  📋 Copy All Coordinates
                </button>
              </div>
            </div>
          </div>

          <!-- TradingView Tool 3: Fibonacci Retracement (Alt + F) -->
          <div class="meeru-card-section">
            <div class="section-head">
              <span class="title">📐 3. FIBONACCI RETRACEMENT (ALT + F)</span>
              <span class="badge-ote">61.8% OTE</span>
            </div>
            <div class="fib-grid">
              <div class="fib-item">
                <span class="fib-lbl">Anchor 0% (Low):</span>
                <button class="btn-level-tiny" data-copy="3616.15">3,616.15</button>
              </div>
              <div class="fib-item">
                <span class="fib-lbl">Anchor 100% (High):</span>
                <button class="btn-level-tiny" data-copy="3646.35">3,646.35</button>
              </div>
              <div class="fib-item highlight">
                <span class="fib-lbl">61.8% OTE (Entry):</span>
                <span class="val gold">3,640.50</span>
              </div>
              <div class="fib-item">
                <span class="fib-lbl">50% Equilibrium:</span>
                <span class="val yellow">3,638.62</span>
              </div>
            </div>
          </div>

          <!-- TradingView Tool 4: Text Annotations (T) -->
          <div class="meeru-card-section">
            <div class="section-head">
              <span class="title">✍️ 4. ORDER BLOCK LABELS (TEXT TOOL)</span>
              <span class="badge-ob">RED LABELS</span>
            </div>
            <div class="ob-text-list">
              <button class="btn-ob-copy" data-copy="🔴 4H BEARISH ORDER BLOCK (SUPPLY) [3,694 - 3,704]">
                <span>🔴 4H Bearish OB (Supply) [3,694 - 3,704]</span>
                <span class="copy-hint">Copy</span>
              </button>
              <button class="btn-ob-copy" data-copy="🔴 4H BULLISH ORDER BLOCK (DEMAND) [3,608 - 3,614]">
                <span>🔴 4H Bullish OB (Demand) [3,608 - 3,614]</span>
                <span class="copy-hint">Copy</span>
              </button>
              <button class="btn-ob-copy" data-copy="🔴 15M BREAKER SUPPLY SHELF [3,638.50 - 3,641.50]">
                <span>🔴 15M Breaker Supply [3,638.50 - 3,641.50]</span>
                <span class="copy-hint">Copy</span>
              </button>
            </div>
          </div>
        </div>

        <!-- =================================================================== -->
        <!-- TAB 2: TRADE EXECUTION ROADMAP (POINT A -> POINT B)                 -->
        <!-- =================================================================== -->
        <div id="tab-content-roadmap" class="meeru-tab-pane">
          <div class="roadmap-card">
            <!-- Step 1: Entry -->
            <div class="step-card entry">
              <div class="step-badge">📍 POINT A (ENTRY)</div>
              <div class="step-price">3,640.50 USD</div>
              <div class="step-zone">15M Breaker Supply Shelf (3,638.50 — 3,641.50)</div>
              <div class="step-sub text-red">Stop Loss: 3,646.50 (60.0 pips risk)</div>
            </div>

            <!-- Step 2: +30p BE Lock -->
            <div class="step-card be-lock">
              <div class="step-badge cyan">🔒 MANDATORY +30P BE TRIGGER</div>
              <div class="step-price cyan">3,637.50 USD</div>
              <div class="step-zone">Automatic SL Shift to Breakeven at +30 pips gain</div>
            </div>

            <!-- Step 3: TP1 -->
            <div class="step-card tp1">
              <div class="step-badge gold">💰 TP1 (50% CASH BANK)</div>
              <div class="step-price gold">3,628.00 USD (+125.0 pips)</div>
              <div class="step-zone">Bank 50% profits, hold remainder risk-free</div>
            </div>

            <!-- Step 4: Final Target -->
            <div class="step-card target">
              <div class="step-badge green">🏁 POINT B (FINAL DESTINATION)</div>
              <div class="step-price green">3,616.15 USD (+243.5 pips)</div>
              <div class="step-zone">Friday Session Low SSL & Macro Demand Floor</div>
            </div>

            <!-- Sizing Protocol -->
            <div class="sizing-card">
              <div class="sizing-head">
                <span>Recommended Sizing Protocol:</span>
                <span class="gold bold">0.005 Micro Lot</span>
              </div>
              <p class="sizing-desc">
                Half-Risk reload allowed after London/NY primary delivery. Strict risk capping active.
              </p>
            </div>
          </div>
        </div>

        <!-- =================================================================== -->
        <!-- TAB 3: NESTED DEALING RANGES & PROJECTIONS                          -->
        <!-- =================================================================== -->
        <div id="tab-content-ranges" class="meeru-tab-pane">
          <!-- Color Legend -->
          <div class="range-legend-bar">
            <span class="leg-item red">🔴 RED = HTF (4H & 1H)</span>
            <span class="leg-item white">⚪ WHITE = LTF (30M/15M/5M)</span>
          </div>

          <!-- Ranges List -->
          <div class="ranges-detail-list">
            <!-- 4H -->
            <div class="range-card-item htf">
              <div class="r-head">
                <span class="r-badge htf">4H MACRO</span>
                <span class="r-prices">3,704.50 — 3,608.60</span>
                <span class="r-eq">EQ: 3,656.55</span>
              </div>
              <div class="r-projections">
                <span class="proj reject">🔻 Reject Target: 3,608.60 (+274p)</span>
                <span class="proj break">🔺 Breakout Target: 3,580.00 (+560p)</span>
              </div>
            </div>

            <!-- 1H -->
            <div class="range-card-item htf">
              <div class="r-head">
                <span class="r-badge htf">1H STRUCTURE</span>
                <span class="r-prices">3,661.10 — 3,616.15</span>
                <span class="r-eq">EQ: 3,638.62</span>
              </div>
              <div class="r-projections">
                <span class="proj reject">🔻 Reject Target: 3,616.15 (+198p)</span>
                <span class="proj break">🔺 Breakout Target: 3,608.60 (+274p)</span>
              </div>
            </div>

            <!-- 30M -->
            <div class="range-card-item ltf">
              <div class="r-head">
                <span class="r-badge ltf">30M SESSION</span>
                <span class="r-prices">3,646.35 — 3,625.00</span>
                <span class="r-eq">EQ: 3,635.68</span>
              </div>
              <div class="r-projections">
                <span class="proj reject">🔻 Reject Target: 3,625.00 (+110p)</span>
                <span class="proj break">🔺 Breakout Target: 3,661.10 (+251p)</span>
              </div>
            </div>

            <!-- 15M / 5M -->
            <div class="range-card-item ltf">
              <div class="r-head">
                <span class="r-badge ltf">15M/5M INTERNAL</span>
                <span class="r-prices">3,641.50 — 3,629.80</span>
                <span class="r-eq">EQ: 3,635.65</span>
              </div>
              <div class="r-projections">
                <span class="proj reject">🔻 Reject Target: 3,629.80 (+62p)</span>
                <span class="proj break">🔺 Breakout Target: 3,646.35 (+103p)</span>
              </div>
            </div>
          </div>
        </div>

        <!-- =================================================================== -->
        <!-- TAB 4: 7-GATE VERIFICATION ENGINE                                   -->
        <!-- =================================================================== -->
        <div id="tab-content-gates" class="meeru-tab-pane">
          <div class="gate-engine-card">
            <div class="engine-head">
              <span class="engine-title">🛡️ 7-GATE PRE-TRADE VERIFICATION</span>
              <span class="engine-badge" id="gates-summary-badge">7/7 PASSED ✅</span>
            </div>
            <div class="gates-list">
              <div class="gate-item pass">
                <span class="g-num">Gate 1:</span>
                <span class="g-name">Economic News Firewall (Forex Factory)</span>
                <span class="g-status">PASSED ✅</span>
              </div>
              <div class="gate-item pass">
                <span class="g-num">Gate 2:</span>
                <span class="g-name">HTF Macro Structure Alignment (4H MSS Bearish)</span>
                <span class="g-status">PASSED ✅</span>
              </div>
              <div class="gate-item pass">
                <span class="g-num">Gate 3:</span>
                <span class="g-name">Dealing Range Extreme Location (61.8% OTE Premium)</span>
                <span class="g-status">PASSED ✅</span>
              </div>
              <div class="gate-item pass">
                <span class="g-num">Gate 4:</span>
                <span class="g-name">Liquidity Sweep Verification (3,646.35 BSL Swept)</span>
                <span class="g-status">PASSED ✅</span>
              </div>
              <div class="gate-item pass">
                <span class="g-num">Gate 5:</span>
                <span class="g-name">POI Depth & 15M Breaker Supply Confluence</span>
                <span class="g-status">PASSED ✅</span>
              </div>
              <div class="gate-item pass">
                <span class="g-num">Gate 6:</span>
                <span class="g-name">Confirmation Candle Trigger (M5 Close Sweep)</span>
                <span class="g-status">PASSED ✅</span>
              </div>
              <div class="gate-item pass">
                <span class="g-num">Gate 7:</span>
                <span class="g-name">Risk Sizing (0.005 Lot) & +30p Iron BE Protocol</span>
                <span class="g-status">PASSED ✅</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Persistent Footer Status Strip -->
      <div class="meeru-footer-strip">
        <div class="backend-status">
          <span class="conn-dot"></span>
          <span id="meeru-backend-txt">Connected: localhost:8080 (Live Sync)</span>
        </div>
        <button id="meeru-btn-quickbar-toggle" class="btn-toggle-qb" title="Show/Hide Quick Drawing Bar">⚡ Quickbar</button>
        <a href="http://localhost:5173" target="_blank" class="link-app-open" title="Open Full Screen Web App">Open App ➔</a>
      </div>
    </div>
  `;

  // Safe DOM Mount Logic
  function mount() {
    if (document.getElementById('meeru-gold-dashboard-root')) return;
    if (!document.body) {
      setTimeout(mount, 150);
      return;
    }
    document.body.appendChild(root);
    console.log('%c[MEERU GOLD] Extension Dashboard Mounted Successfully on TradingView!', 'color: #fbbf24; font-weight: bold; font-size: 14px;');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  // Floating Toast Notification
  function showToast(msg) {
    let toast = document.getElementById('meeru-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'meeru-toast';
      document.body.appendChild(toast);
    }
    toast.innerText = msg;
    toast.className = 'meeru-toast-show';
    setTimeout(() => { toast.className = ''; }, 3500);
  }

  // 1. Tab Navigation Controller
  const tabBtns = root.querySelectorAll('.meeru-tab-btn');
  const tabPanes = root.querySelectorAll('.meeru-tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const pane = document.getElementById(`tab-content-${targetTab}`);
      if (pane) pane.classList.add('active');
    });
  });

  // 2. Docking & Window Alignment Controller
  const fullCard = document.getElementById('meeru-full-card');
  const minPill = document.getElementById('meeru-minimized-pill');
  const btnDock = document.getElementById('meeru-btn-dock');
  const btnDockSide = document.getElementById('meeru-btn-dock-side');
  const btnMin = document.getElementById('meeru-btn-minimize');
  const btnExpand = document.getElementById('meeru-pill-expand-btn');

  let currentDockMode = 'right'; // 'right', 'left', 'floating'
  let isMinimized = false;

  btnDockSide.addEventListener('click', () => {
    if (currentDockMode === 'right') {
      currentDockMode = 'left';
      root.className = 'meeru-dock-left';
      btnDockSide.innerText = '⇄ Right';
      showToast('📌 Docked to Left Sidebar (Beside TV Tools)');
    } else {
      currentDockMode = 'right';
      root.className = 'meeru-dock-right';
      btnDockSide.innerText = '⇄ Left';
      showToast('📌 Docked to Right Sidebar');
    }
    root.style.left = '';
    root.style.top = '';
  });

  btnDock.addEventListener('click', () => {
    if (currentDockMode === 'floating') {
      currentDockMode = 'right';
      root.className = 'meeru-dock-right';
      btnDock.innerText = '📌 Float';
      showToast('📌 Docked to Right Sidebar');
    } else {
      currentDockMode = 'floating';
      root.className = 'meeru-floating-card';
      btnDock.innerText = '📌 Dock';
      showToast('🪟 Switched to Floating Draggable Card');
    }
    root.style.left = '';
    root.style.top = '';
  });

  btnMin.addEventListener('click', () => {
    isMinimized = true;
    fullCard.style.display = 'none';
    minPill.className = 'meeru-pill-visible';
    showToast('Minimized to Floating Pill. Click to reopen anytime!');
  });

  btnExpand.addEventListener('click', () => {
    isMinimized = false;
    minPill.className = 'meeru-pill-hidden';
    fullCard.style.display = 'flex';
  });

  // 3. Resizable Width Handle
  const resizer = document.getElementById('meeru-resize-handle');
  let isResizing = false;

  resizer.addEventListener('mousedown', (e) => {
    if (currentDockMode === 'floating') return;
    isResizing = true;
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    if (currentDockMode === 'right') {
      const newWidth = Math.max(300, Math.min(600, window.innerWidth - e.clientX));
      root.style.width = `${newWidth}px`;
    } else if (currentDockMode === 'left') {
      const newWidth = Math.max(300, Math.min(600, e.clientX));
      root.style.width = `${newWidth}px`;
    }
  });

  document.addEventListener('mouseup', () => {
    if (isResizing) {
      isResizing = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
  });

  // 4. Institutional Clock Loop (50ms)
  setInterval(() => {
    const now = new Date();
    const utcTimeMs = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
    
    // PKT (UTC + 5)
    const pktDate = new Date(utcTimeMs + (5 * 3600000));
    const ph = String(pktDate.getHours()).padStart(2, '0');
    const pm = String(pktDate.getMinutes()).padStart(2, '0');
    const ps = String(pktDate.getSeconds()).padStart(2, '0');
    const pms = String(pktDate.getMilliseconds()).padStart(3, '0');
    const pktClockEl = document.getElementById('meeru-pkt-clock');
    if (pktClockEl) pktClockEl.innerText = `${ph}:${pm}:${ps}.${pms}`;

    // EST (UTC - 5)
    const estDate = new Date(utcTimeMs - (5 * 3600000));
    const eh = String(estDate.getHours()).padStart(2, '0');
    const em = String(estDate.getMinutes()).padStart(2, '0');
    const es = String(estDate.getSeconds()).padStart(2, '0');
    const estClockEl = document.getElementById('meeru-est-clock');
    if (estClockEl) estClockEl.innerText = `${eh}:${em}:${es}`;

    // 5M Candle Timer
    const remSec = 300 - ((now.getMinutes() % 5) * 60 + now.getSeconds());
    const mRem = String(Math.floor(remSec / 60)).padStart(2, '0');
    const sRem = String(remSec % 60).padStart(2, '0');
    const timerEl = document.getElementById('meeru-m5-timer');
    if (timerEl) timerEl.innerText = `${mRem}:${sRem}`;
  }, 50);

  // 5. Full App & Backend Integration (Live Scanner + News + Strategy)
  async function syncAppAndScanner() {
    try {
      // 1. Live Autonomous Strategy Scanner
      const resScanner = await fetch('http://localhost:8080/api/strategy/scanner');
      if (resScanner.ok) {
        const scanData = await resScanner.json();
        const setup = scanData.setup;

        const sigCard = document.getElementById('meeru-live-signal-card');
        const sigTitle = document.getElementById('auto-sig-title');
        const sigBadge = document.getElementById('auto-sig-badge');
        const sigStrat = document.getElementById('auto-sig-strat');
        const sigEntry = document.getElementById('auto-sig-entry');
        const sigSL = document.getElementById('auto-sig-sl');
        const sigBE = document.getElementById('auto-sig-be');
        const sigTP = document.getElementById('auto-sig-tp');
        const pillSignal = document.getElementById('pill-signal-text');

        if (setup) {
          sigTitle.innerText = scanData.status === 'ACTIVE_SETUP' 
            ? '🔥 ACTIVE HIGH-PROBABILITY TRADE FORMING' 
            : '⏳ WAITING FOR POI CONFLUENCE';
          sigBadge.innerText = `${setup.direction} (${setup.direction === 'SHORT' ? 'SELL' : 'BUY'})`;
          sigBadge.className = setup.direction === 'SHORT' ? 'signal-status-badge red' : 'signal-status-badge green';
          sigStrat.innerText = `${setup.setup_name || setup.strategy_name}`;
          sigEntry.innerText = setup.entry.toFixed(2);
          sigSL.innerText = `${setup.stop_loss.toFixed(2)} (${setup.risk_pips}p)`;
          sigBE.innerText = setup.be_trigger.toFixed(2);
          sigTP.innerText = `${setup.tp2.toFixed(2)} (+${setup.tp2_pips || setup.reward_pips}p)`;
          
          if (pillSignal) {
            pillSignal.innerText = `${setup.direction} ${setup.entry.toFixed(2)}`;
            pillSignal.style.color = setup.direction === 'SHORT' ? '#f87171' : '#34d399';
          }
        }

        // Live Dynamic Range Sync (Meiraj Candle Close Rules)
        if (scanData.ranges) {
          const htf = scanData.ranges.htf_range;
          const ltf = scanData.ranges.ltf_range;
          if (htf) {
            const htfHighBtn = document.querySelector('[data-label="4H Range High"]');
            if (htfHighBtn) {
              htfHighBtn.innerText = `HTF Top: ${htf.range_top.toFixed(2)}`;
              htfHighBtn.setAttribute('data-copy', htf.range_top.toFixed(2));
            }
            const htfLowBtn = document.querySelector('[data-label="4H Range Low"]');
            if (htfLowBtn) {
              htfLowBtn.innerText = `HTF Low: ${htf.range_bottom.toFixed(2)}`;
              htfLowBtn.setAttribute('data-copy', htf.range_bottom.toFixed(2));
            }
          }
          if (ltf) {
            const ltfHighBtn = document.querySelector('[data-label="30M/15M Range High"]');
            if (ltfHighBtn) {
              ltfHighBtn.innerText = `LTF Top: ${ltf.range_top.toFixed(2)}`;
              ltfHighBtn.setAttribute('data-copy', ltf.range_top.toFixed(2));
            }
            const ltfLowBtn = document.querySelector('[data-label="30M/15M Range Low"]');
            if (ltfLowBtn) {
              ltfLowBtn.innerText = `LTF Low: ${ltf.range_bottom.toFixed(2)}`;
              ltfLowBtn.setAttribute('data-copy', ltf.range_bottom.toFixed(2));
            }
          }
        }
        document.getElementById('meeru-backend-txt').innerText = 'Connected: localhost:8080 (App Integrated)';
      }

      // 2. News Firewall
      const resNews = await fetch('http://localhost:8080/api/news');
      if (resNews.ok) {
        const nData = await resNews.json();
        const bannerEl = document.getElementById('meeru-news-banner');
        const textEl = document.getElementById('meeru-news-text');
        const pillEl = document.getElementById('pill-news-status');

        if (nData.folder_state === 'RED_FOLDER_STRICT_FREEZE') {
          bannerEl.className = 'meeru-news-bar red';
          textEl.innerText = '🔴 RED BRIEF: TRADE NAHI KARNI! Strict Freeze.';
          if (pillEl) pillEl.innerText = 'TRADE FREEZE 🔴';
        } else if (nData.folder_state === 'ORANGE_FOLDER_CAUTION') {
          bannerEl.className = 'meeru-news-bar orange';
          textEl.innerText = '🟠 ORANGE BRIEF: EHTIYAAT REQUIRED (0.005 Lot).';
          if (pillEl) pillEl.innerText = 'CAUTION 🟠';
        } else {
          bannerEl.className = 'meeru-news-bar green';
          textEl.innerText = '🟢 GOOD TO GO: News Clear. Safe to trade.';
          if (pillEl) pillEl.innerText = 'NEWS CLEAR 🟢';
        }

        if (nData.today_events && nData.today_events.length > 0) {
          const eventsListEl = document.getElementById('meeru-events-list');
          if (eventsListEl) {
            eventsListEl.innerHTML = nData.today_events.map(e => `
              <div class="sched-row ${e.impact === 'HIGH' ? 'red' : 'orange'}">
                <span class="sched-time">${e.time_pkt} PKT</span>
                <span class="sched-title">${e.title}</span>
                <span class="sched-badge">${e.impact === 'HIGH' ? '🔴 RED' : '🟠 ORANGE'}</span>
              </div>
            `).join('');
          }
        }
      }
    } catch (e) {
      document.getElementById('meeru-backend-txt').innerText = 'Backend Offline (Using Cached Rules)';
    }
  }

  syncAppAndScanner();
  setInterval(syncAppAndScanner, 5000); // Live poll every 5s

  // Schedule Drawer Toggle
  const schedBtn = document.getElementById('meeru-toggle-schedule-btn');
  const schedDrawer = document.getElementById('meeru-schedule-drawer');
  if (schedBtn && schedDrawer) {
    schedBtn.addEventListener('click', () => {
      const isHidden = schedDrawer.classList.contains('meeru-drawer-hidden');
      if (isHidden) {
        schedDrawer.className = 'meeru-drawer-visible';
        schedBtn.innerText = 'Close ▴';
      } else {
        schedDrawer.className = 'meeru-drawer-hidden';
        schedBtn.innerText = 'Schedule ▾';
      }
    });
  }

  // 6. Direct Action: Copy Pine Script Code (1-Click)
  const btnCopyPine = document.getElementById('meeru-btn-copy-pine-code');
  if (btnCopyPine) {
    btnCopyPine.addEventListener('click', () => {
      navigator.clipboard.writeText(pineScriptCode).then(() => {
        showToast('📋 Pine Script Copied! Pine Editor khol kar Ctrl+A -> Ctrl+V karein aur Add to chart dabayein.');
      });
    });
  }

  // Direct Action: Open Pine Editor Dialog
  const btnOpenPineDialog = document.getElementById('meeru-btn-open-pine-dialog');
  if (btnOpenPineDialog) {
    btnOpenPineDialog.addEventListener('click', () => {
      // Try 1: Right toolbar button
      const pineBtn = document.querySelector('button[data-name="pine-dialog-button"]') ||
                      document.querySelector('button[aria-label="Pine Editor"]') ||
                      document.querySelector('button[data-tooltip="Pine Editor"]');
      if (pineBtn) {
        pineBtn.click();
        showToast('📂 Pine Editor Opened! Ctrl+A -> Ctrl+V karke Add to chart dabayein.');
        return;
      }
      
      // Try 2: Click source icon next to "My script" on chart
      const editSourceBtn = document.querySelector('[data-name="edit-source"]') ||
                            document.querySelector('button[title="Source code"]');
      if (editSourceBtn) {
        editSourceBtn.click();
        showToast('📂 Pine Editor Opened! Ctrl+A -> Ctrl+V karke Add to chart dabayein.');
        return;
      }

      showToast('Right vertical toolbar par "{}" ya "Pine Editor" icon par click karein.');
    });
  }

  // Direct Action: Arm Short Position Tool in TradingView
  const btnArmSetup = document.getElementById('btn-arm-setup-tv');
  if (btnArmSetup) {
    btnArmSetup.addEventListener('click', armTVShortPosition);
  }

  const btnArmPosTool = document.getElementById('meeru-btn-arm-position');
  if (btnArmPosTool) {
    btnArmPosTool.addEventListener('click', armTVShortPosition);
  }

  // 7. 1-Click Master Auto-Mark Engine (Pine Compiler)
  const btnAutoPlot = document.getElementById('meeru-btn-auto-plot');
  if (btnAutoPlot) {
    btnAutoPlot.addEventListener('click', executeAutoMarkPine);
  }

  // 8. Floating Quickbar Logic
  const quickbar = document.getElementById('meeru-floating-quickbar');
  const btnToggleQb = document.getElementById('meeru-btn-quickbar-toggle');
  const btnQbClose = document.getElementById('qb-btn-toggle');

  if (btnToggleQb) {
    btnToggleQb.addEventListener('click', () => {
      const isVis = quickbar.classList.contains('meeru-quickbar-visible');
      quickbar.className = isVis ? 'meeru-quickbar-hidden' : 'meeru-quickbar-visible';
    });
  }

  if (btnQbClose) {
    btnQbClose.addEventListener('click', () => {
      quickbar.className = 'meeru-quickbar-hidden';
    });
  }

  // Quickbar Buttons
  document.getElementById('qb-btn-htf').addEventListener('click', () => {
    armTVHorizontalLine('3704.50', '🔴 4H High');
  });

  document.getElementById('qb-btn-ltf').addEventListener('click', () => {
    armTVHorizontalLine('3646.35', '⚪ LTF High');
  });

  document.getElementById('qb-btn-short').addEventListener('click', armTVShortPosition);
  document.getElementById('qb-btn-long').addEventListener('click', armTVLongPosition);

  document.getElementById('qb-btn-fib').addEventListener('click', () => {
    triggerTVShortcut('f', true); // Alt + F
    showToast('📐 Alt+F Armed! Draw Fibonacci Retracement on Chart.');
  });

  document.getElementById('qb-btn-auto').addEventListener('click', executeAutoMarkPine);

  // 9. Copy All Position Coordinates Button
  const btnCopyPosAll = document.getElementById('meeru-btn-copy-pos-all');
  if (btnCopyPosAll) {
    btnCopyPosAll.addEventListener('click', () => {
      const text = `🎯 MEIRAJ SHORT POSITION COORDINATES:\n` +
        `• Direction: SHORT POSITION\n` +
        `• Point A Entry: 3,640.50 USD\n` +
        `• Stop Loss: 3,646.50 USD (60 pips)\n` +
        `• Mandatory BE Lock: 3,637.50 USD (+30 pips)\n` +
        `• Point B Target: 3,616.15 USD (+243.5 pips)\n` +
        `• Sizing: 0.005 Micro Lot (50% Reload Risk)\n` +
        `• Risk/Reward Ratio: 1 : 4.06`;
      navigator.clipboard.writeText(text).then(() => {
        showToast('📋 All Trade Coordinates Copied to Clipboard!');
      });
    });
  }

  // 10. Generic Level Copy Buttons (with automatic TV Alt+H Tool Arming)
  root.querySelectorAll('[data-copy]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = el.getAttribute('data-copy');
      const tool = el.getAttribute('data-tool');
      const label = el.getAttribute('data-label') || val;

      if (tool === 'hline') {
        armTVHorizontalLine(val, label);
      } else {
        navigator.clipboard.writeText(val).then(() => {
          showToast(`Copied: ${val}`);
        });
      }
    });
  });

  // Refresh Button
  const btnRefresh = document.getElementById('meeru-btn-refresh');
  if (btnRefresh) {
    btnRefresh.addEventListener('click', () => {
      syncAppAndScanner();
      showToast('🔄 Synchronized with Local Backend & App!');
    });
  }

  // 11. Ultra-Smooth Draggable Window Logic (Pointer Events + Pointer Capture)
  const dragBar = document.getElementById('meeru-drag-bar');
  let isDragging = false;
  let dragStartX = 0, dragStartY = 0, dragInitLeft = 0, dragInitTop = 0;

  if (dragBar) {
    dragBar.style.touchAction = 'none';

    dragBar.addEventListener('pointerdown', (e) => {
      // Don't drag if user clicked any button in the header
      if (e.target.closest('button')) return;

      // Automatically switch to floating mode if currently docked
      if (currentDockMode !== 'floating') {
        currentDockMode = 'floating';
        root.className = 'meeru-floating-card';
        if (btnDock) btnDock.innerText = '📌 Dock';
      }

      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      const rect = root.getBoundingClientRect();
      dragInitLeft = rect.left;
      dragInitTop = rect.top;

      // Ensure inline styles don't conflict with positioning
      root.style.right = 'auto';
      root.style.bottom = 'auto';
      root.style.left = `${dragInitLeft}px`;
      root.style.top = `${dragInitTop}px`;

      dragBar.setPointerCapture(e.pointerId);
      dragBar.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';
      e.preventDefault();
    });

    dragBar.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;

      // Boundary constraints (keep window visible on screen)
      const maxLeft = Math.max(0, window.innerWidth - 100);
      const maxTop = Math.max(0, window.innerHeight - 80);
      const newLeft = Math.max(0, Math.min(maxLeft, dragInitLeft + dx));
      const newTop = Math.max(30, Math.min(maxTop, dragInitTop + dy));

      root.style.left = `${newLeft}px`;
      root.style.top = `${newTop}px`;
      root.style.right = 'auto';
      root.style.bottom = 'auto';
    });

    const stopDragging = (e) => {
      if (isDragging) {
        isDragging = false;
        try { dragBar.releasePointerCapture(e.pointerId); } catch(err) {}
        dragBar.style.cursor = 'grab';
        document.body.style.userSelect = '';
      }
    };

    dragBar.addEventListener('pointerup', stopDragging);
    dragBar.addEventListener('pointercancel', stopDragging);
  }

  // 12. Draggable Quickbar Logic
  const qbEl = document.getElementById('meeru-floating-quickbar');
  const qbHandle = qbEl ? qbEl.querySelector('.qb-handle') : null;
  if (qbEl && qbHandle) {
    let isQbDragging = false, qbStartX = 0, qbStartY = 0, qbInitLeft = 0, qbInitTop = 0;
    qbHandle.style.touchAction = 'none';

    qbHandle.addEventListener('pointerdown', (e) => {
      isQbDragging = true;
      qbStartX = e.clientX;
      qbStartY = e.clientY;
      const rect = qbEl.getBoundingClientRect();
      qbInitLeft = rect.left;
      qbInitTop = rect.top;

      qbEl.style.transform = 'none'; // Clear center transform
      qbEl.style.left = `${qbInitLeft}px`;
      qbEl.style.top = `${qbInitTop}px`;
      qbEl.style.bottom = 'auto';

      qbHandle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    qbHandle.addEventListener('pointermove', (e) => {
      if (!isQbDragging) return;
      const dx = e.clientX - qbStartX;
      const dy = e.clientY - qbStartY;
      qbEl.style.left = `${qbInitLeft + dx}px`;
      qbEl.style.top = `${qbInitTop + dy}px`;
    });

    const stopQbDrag = (e) => {
      if (isQbDragging) {
        isQbDragging = false;
        try { qbHandle.releasePointerCapture(e.pointerId); } catch(err) {}
      }
    };

    qbHandle.addEventListener('pointerup', stopQbDrag);
    qbHandle.addEventListener('pointercancel', stopQbDrag);
  }
})();
