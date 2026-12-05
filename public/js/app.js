import { escapeHTML, hydrateRuntimeConfig } from './config-loader.js';

let marketAssets = [];
let activeCategory = 'all';
let activeTvSymbol = 'OANDA:XAUUSD';
let binanceSocket = null;

// ======================================================
// 1. LIVE CLOCK & INTERSECTION OBSERVER ANIMATIONS
// ======================================================
function initClockAndAnimations() {
  const clockEl = document.getElementById('utc-clock');
  const updateClock = () => {
    if (clockEl) {
      clockEl.textContent = new Date().toISOString().slice(11, 19) + ' UTC';
    }
  };
  updateClock();
  setInterval(updateClock, 1000);

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );

  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
}

// ======================================================
// 2. TRADINGVIEW OFFICIAL EMBEDDED WIDGETS
// ======================================================
function mountTradingViewTickerTape() {
  const container = document.getElementById('tv-ticker-tape');
  if (!container) return;
  const widgetDiv = container.querySelector('.tradingview-widget-container__widget');
  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    symbols: [
      { proName: 'OANDA:XAUUSD', title: 'Gold' },
      { proName: 'BINANCE:BTCUSDT', title: 'Bitcoin' },
      { proName: 'FX:EURUSD', title: 'EUR/USD' },
      { proName: 'FX:GBPUSD', title: 'GBP/USD' },
      { proName: 'FOREXCOM:SPXUSD', title: 'S&P 500' },
      { proName: 'NASDAQ:NDX', title: 'NAS 100' },
      { proName: 'TVC:USOIL', title: 'WTI Oil' }
    ],
    showSymbolLogo: true,
    isTransparent: true,
    displayMode: 'adaptive',
    colorTheme: 'dark',
    locale: 'en'
  });
  widgetDiv.appendChild(script);
}

function mountTradingViewCalendar() {
  const container = document.getElementById('tv-econ-calendar');
  if (!container) return;
  const widgetDiv = container.querySelector('.tradingview-widget-container__widget');
  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    colorTheme: 'dark',
    isTransparent: true,
    width: '100%',
    height: '100%',
    locale: 'en',
    importanceFilter: '0,1',
    countryFilter: 'us,eu,gb,jp,au'
  });
  widgetDiv.appendChild(script);
}

function loadTradingViewChart(symbol) {
  activeTvSymbol = symbol;
  const target = document.getElementById('tv-advanced-chart');
  if (!target) return;
  target.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container h-full w-full';
  wrapper.innerHTML = `<div class="tradingview-widget-container__widget h-full w-full"></div>`;

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    autosize: true,
    symbol,
    interval: '15',
    timezone: 'Etc/UTC',
    theme: 'dark',
    style: '1',
    locale: 'en',
    backgroundColor: 'rgba(10, 11, 15, 1)',
    gridColor: 'rgba(212, 175, 55, 0.06)',
    allow_symbol_change: true,
    calendar: false,
    support_host: 'https://www.tradingview.com'
  });

  wrapper.appendChild(script);
  target.appendChild(wrapper);
}

// ======================================================
// 3. LIVE MARKETS SCANNER + REAL-TIME BINANCE WSS
// ======================================================
function formatPrice(val, decimals = 2) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '--';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function signalBadgeClass(signal) {
  if (signal.includes('STRONG BUY')) return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
  if (signal.includes('BUY')) return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25';
  if (signal.includes('STRONG SELL')) return 'bg-red-500/20 text-red-300 border-red-400/40';
  if (signal.includes('SELL')) return 'bg-red-500/10 text-red-400 border-red-500/25';
  return 'bg-zinc-500/15 text-zinc-300 border-white/10';
}

function renderMarketsTable() {
  const tbody = document.getElementById('markets-table-body');
  if (!tbody) return;

  const filtered =
    activeCategory === 'all'
      ? marketAssets
      : marketAssets.filter((a) => a.category === activeCategory);

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="px-5 py-8 text-center text-zinc-400">No live assets available for this category right now.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((asset) => {
      const pos = asset.changePct >= 0;
      const pctColor = pos ? 'text-emerald-400' : 'text-red-400';
      const sign = pos ? '+' : '';

      return `
        <tr data-stream="${escapeHTML(asset.streamKey)}" class="transition hover:bg-white/[0.03]">
          <td class="px-5 py-3.5">
            <div class="font-bold text-white">${escapeHTML(asset.symbol)}</div>
            <div class="text-[11px] text-zinc-400">${escapeHTML(asset.name)}</div>
          </td>
          <td class="px-5 py-3.5">
            <span class="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
              ${escapeHTML(asset.category)}
            </span>
          </td>
          <td class="px-5 py-3.5 text-right font-mono-num font-bold text-white" data-cell="price">
            ${formatPrice(asset.price, asset.decimals)}
          </td>
          <td class="px-5 py-3.5 text-right font-mono-num font-semibold ${pctColor}" data-cell="change">
            ${sign}${asset.changePct.toFixed(2)}%
          </td>
          <td class="px-5 py-3.5 text-center font-mono-num text-xs text-zinc-300">
            ${asset.rsi !== null ? asset.rsi : '--'}
          </td>
          <td class="px-5 py-3.5 text-xs font-semibold text-gold-300">
            ${escapeHTML(asset.bias)}
          </td>
          <td class="px-5 py-3.5">
            <span class="inline-block rounded-md border px-2.5 py-1 text-[10px] font-bold tracking-wider ${signalBadgeClass(asset.signal)}">
              ${escapeHTML(asset.signal)}
            </span>
          </td>
          <td class="px-5 py-3.5 text-right">
            <button
              type="button"
              data-load-tv="${escapeHTML(asset.tvSymbol)}"
              class="btn-outline-gold rounded-lg px-2.5 py-1 text-[11px] font-semibold"
            >
              Chart ↗
            </button>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('[data-load-tv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sym = btn.getAttribute('data-load-tv');
      loadTradingViewChart(sym);
      document.getElementById('terminal')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

async function fetchMarkets() {
  try {
    const res = await fetch('/api/markets');
    if (!res.ok) throw new Error('Market API error');
    const payload = await res.json();
    marketAssets = payload.assets || [];

    const countEl = document.getElementById('stat-asset-count');
    if (countEl) countEl.textContent = String(marketAssets.length);

    const syncEl = document.getElementById('markets-last-sync');
    if (syncEl) syncEl.textContent = `Last Sync: ${new Date().toISOString().slice(11, 19)} UTC`;

    renderMarketsTable();
  } catch (err) {
    console.error('Market fetch failed:', err);
  }
}

function connectCryptoWebSocket() {
  if (binanceSocket && binanceSocket.readyState <= 1) return;

  const streams = 'btcusdt@ticker/ethusdt@ticker/solusdt@ticker/bnbusdt@ticker/xrpusdt@ticker';
  binanceSocket = new WebSocket(`wss://data-stream.binance.vision/stream?streams=${streams}`);

  binanceSocket.onopen = () => {
    const label = document.getElementById('ws-status-label');
    if (label) label.textContent = 'WSS STREAM LIVE';
  };

  binanceSocket.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      const d = msg?.data;
      if (!d || !d.s) return;

      const sym = d.s;
      const newPrice = Number(d.c);
      const newPct = Number(d.P);

      const asset = marketAssets.find((a) => a.streamKey === sym);
      if (!asset) return;

      const prevPrice = asset.price;
      asset.price = newPrice;
      asset.changePct = Number(newPct.toFixed(2));

      const row = document.querySelector(`tr[data-stream="${sym}"]`);
      if (!row) return;

      const priceCell = row.querySelector('[data-cell="price"]');
      const changeCell = row.querySelector('[data-cell="change"]');

      if (priceCell) {
        priceCell.textContent = formatPrice(newPrice, asset.decimals);
        row.classList.remove('tick-up', 'tick-down');
        void row.offsetWidth; // trigger reflow
        if (newPrice > prevPrice) row.classList.add('tick-up');
        else if (newPrice < prevPrice) row.classList.add('tick-down');
      }

      if (changeCell) {
        const pos = asset.changePct >= 0;
        changeCell.className = `px-5 py-3.5 text-right font-mono-num font-semibold ${pos ? 'text-emerald-400' : 'text-red-400'}`;
        changeCell.textContent = `${pos ? '+' : ''}${asset.changePct.toFixed(2)}%`;
      }
    } catch {
      // Ignore malformed tick frame
    }
  };

  binanceSocket.onclose = () => {
    setTimeout(connectCryptoWebSocket, 5000);
  };
}

// ======================================================
// 4. REAL-TIME ARBITRAGE ENGINE
// ======================================================
async function fetchArbitrage() {
  const tbody = document.getElementById('arbitrage-table-body');
  const venuesBar = document.getElementById('arb-venues-bar');
  try {
    const res = await fetch('/api/arbitrage');
    if (!res.ok) throw new Error('Arbitrage API error');
    const data = await res.json();

    if (venuesBar && Array.isArray(data.venues)) {
      const onlineCount = data.venues.filter((v) => v.status === 'ONLINE').length;
      const statVenueEl = document.getElementById('stat-venue-count');
      if (statVenueEl) statVenueEl.textContent = `${onlineCount}/${data.venues.length}`;

      venuesBar.innerHTML = data.venues
        .map((v) => {
          const ok = v.status === 'ONLINE';
          return `
            <div class="glass-card flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs">
              <span class="font-bold text-white">${escapeHTML(v.exchange)}</span>
              <span class="font-mono-num ${ok ? 'text-emerald-400' : 'text-amber-400'}">
                ${ok ? `${v.latencyMs}ms` : 'TIMEOUT'}
              </span>
            </div>
          `;
        })
        .join('');
    }

    const opps = data.opportunities || [];
    if (opps.length > 0) {
      const top = opps[0];
      const topSpreadEl = document.getElementById('stat-top-spread');
      const topPairEl = document.getElementById('stat-top-pair');
      if (topSpreadEl) topSpreadEl.textContent = `${top.grossSpreadPct.toFixed(3)}%`;
      if (topPairEl) topPairEl.textContent = `${top.pair} (${top.buyVenue} → ${top.sellVenue})`;
    }

    if (!tbody) return;
    if (opps.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="px-5 py-8 text-center text-zinc-400">No cross-exchange quotes returned in this cycle.</td></tr>`;
      return;
    }

    tbody.innerHTML = opps
      .map((op) => {
        const netPositive = op.netSpreadPct > 0;
        const badgeClass =
          op.signal === 'ARB EXECUTE'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
            : op.signal === 'CROSS-BOOK WATCH'
            ? 'bg-gold-500/20 text-gold-300 border-gold-400/40'
            : 'bg-white/5 text-zinc-400 border-white/10';

        return `
          <tr class="transition hover:bg-white/[0.03]">
            <td class="px-5 py-3.5 font-bold text-white">${escapeHTML(op.pair)}</td>
            <td class="px-5 py-3.5">
              <span class="font-semibold text-emerald-300">${escapeHTML(op.buyVenue)}</span>
              <span class="ml-2 font-mono-num text-xs text-zinc-400">@ $${op.buyAsk}</span>
            </td>
            <td class="px-5 py-3.5">
              <span class="font-semibold text-gold-300">${escapeHTML(op.sellVenue)}</span>
              <span class="ml-2 font-mono-num text-xs text-zinc-400">@ $${op.sellBid}</span>
            </td>
            <td class="px-5 py-3.5 text-right font-mono-num font-bold ${op.grossSpreadPct > 0 ? 'text-emerald-400' : 'text-zinc-400'}">
              ${op.grossSpreadPct >= 0 ? '+' : ''}${op.grossSpreadPct.toFixed(4)}%
            </td>
            <td class="px-5 py-3.5 text-right font-mono-num font-semibold ${netPositive ? 'text-emerald-300' : 'text-red-400'}">
              ${op.netSpreadPct >= 0 ? '+' : ''}${op.netSpreadPct.toFixed(4)}%
            </td>
            <td class="px-5 py-3.5 text-right">
              <span class="inline-block rounded-md border px-2.5 py-1 text-[10px] font-bold tracking-wider ${badgeClass}">
                ${escapeHTML(op.signal)}
              </span>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    console.error('Arbitrage scan error:', err);
  }
}

// ======================================================
// 5. ACADEMY CMS RENDERING & INTERACTIVE QUIZZES
// ======================================================
async function loadAcademyContent() {
  try {
    const res = await fetch('/api/content');
    if (!res.ok) throw new Error('Content load failed');
    const data = await res.json();

    const badge = document.getElementById('cms-persistence-badge');
    if (badge) badge.textContent = `Store: ${data.persistence || 'active'}`;

    // Articles
    const articlesEl = document.getElementById('academy-articles');
    if (articlesEl) {
      articlesEl.innerHTML = (data.articles || []).length
        ? data.articles
            .map(
              (a) => `
              <article class="rounded-xl border border-white/10 bg-black/40 p-4">
                <div class="flex items-center justify-between gap-2 text-[11px] text-gold-400">
                  <span class="font-bold uppercase tracking-wider">${escapeHTML(a.category)}</span>
                  <span class="font-mono-num text-zinc-500">${escapeHTML(a.id)}</span>
                </div>
                <h4 class="mt-1 font-bold text-white">${escapeHTML(a.title)}</h4>
                <p class="mt-2 text-xs leading-relaxed text-zinc-300">${escapeHTML(a.body)}</p>
              </article>
            `
            )
            .join('')
        : '<p class="text-xs text-zinc-500">No articles posted yet.</p>';
    }

    // Strategies
    const stratEl = document.getElementById('academy-strategies');
    if (stratEl) {
      stratEl.innerHTML = (data.strategies || []).length
        ? data.strategies
            .map(
              (s) => `
              <div class="rounded-xl border border-gold-500/20 bg-gold-500/5 p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="rounded bg-gold-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-gold-300">${escapeHTML(s.pair)}</span>
                  <span class="text-[11px] font-semibold text-emerald-400">${escapeHTML(s.bias)}</span>
                </div>
                <h4 class="mt-2 font-bold text-white">${escapeHTML(s.title)}</h4>
                <p class="mt-1.5 text-xs leading-relaxed text-zinc-300">${escapeHTML(s.notes)}</p>
              </div>
            `
            )
            .join('')
        : '<p class="text-xs text-zinc-500">No shared strategies yet.</p>';
    }

    // Seminars
    const semEl = document.getElementById('academy-seminars');
    if (semEl) {
      semEl.innerHTML = (data.seminars || []).length
        ? data.seminars
            .map(
              (sem) => `
              <div class="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-300">${escapeHTML(sem.schedule)}</div>
                <h4 class="mt-1 font-bold text-white">${escapeHTML(sem.title)}</h4>
                <p class="mt-1.5 text-xs text-zinc-300">${escapeHTML(sem.notes)}</p>
                ${
                  sem.zoomUrl && sem.zoomUrl.startsWith('http')
                    ? `<a href="${escapeHTML(sem.zoomUrl)}" target="_blank" rel="noopener noreferrer" class="btn-gold mt-3 inline-block rounded-lg px-3.5 py-1.5 text-xs">Join Zoom Room ↗</a>`
                    : `<span class="mt-2 inline-block text-[11px] text-zinc-500">Zoom link announced prior to session start via Telegram</span>`
                }
              </div>
            `
            )
            .join('')
        : '<p class="text-xs text-zinc-500">No upcoming Zoom seminars scheduled.</p>';
    }

    // Interactive Quizzes
    const quizEl = document.getElementById('academy-quizzes');
    if (quizEl) {
      quizEl.innerHTML = (data.quizzes || []).length
        ? data.quizzes
            .map(
              (q, qIdx) => `
              <div class="rounded-xl border border-white/10 bg-black/40 p-4" data-quiz-idx="${qIdx}">
                <p class="text-sm font-bold text-white">${escapeHTML(q.question)}</p>
                <div class="mt-3 space-y-2">
                  ${(q.options || [])
                    .map(
                      (opt, oIdx) => `
                      <button
                        type="button"
                        data-quiz-answer="${oIdx}"
                        data-correct="${q.correctIndex}"
                        class="quiz-opt-btn block w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs text-zinc-200 transition hover:border-gold-400"
                      >
                        ${escapeHTML(opt)}
                      </button>
                    `
                    )
                    .join('')}
                </div>
                <p class="quiz-feedback mt-3 hidden text-xs leading-relaxed"></p>
              </div>
            `
            )
            .join('')
        : '<p class="text-xs text-zinc-500">No active quizzes yet.</p>';

      quizEl.querySelectorAll('.quiz-opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const card = btn.closest('[data-quiz-idx]');
          const qIdx = Number(card.getAttribute('data-quiz-idx'));
          const chosen = Number(btn.getAttribute('data-quiz-answer'));
          const correct = Number(btn.getAttribute('data-correct'));
          const explanation = (data.quizzes[qIdx] || {}).explanation || '';
          const fb = card.querySelector('.quiz-feedback');

          card.querySelectorAll('.quiz-opt-btn').forEach((b) => {
            b.classList.remove('border-emerald-400', 'bg-emerald-500/20', 'border-red-400', 'bg-red-500/20');
          });

          if (chosen === correct) {
            btn.classList.add('border-emerald-400', 'bg-emerald-500/20');
            fb.className = 'quiz-feedback mt-3 text-xs leading-relaxed text-emerald-300';
            fb.textContent = `✓ Correct! ${explanation}`;
          } else {
            btn.classList.add('border-red-400', 'bg-red-500/20');
            fb.className = 'quiz-feedback mt-3 text-xs leading-relaxed text-amber-300';
            fb.textContent = `✕ Not quite. ${explanation}`;
          }
          fb.classList.remove('hidden');
        });
      });
    }
  } catch (err) {
    console.error('Academy load error:', err);
  }
}

// ======================================================
// 6. ADMIN STUDIO MODAL (WEB + TELEGRAM SYNC)
// ======================================================
function initAdminStudio() {
  const modal = document.getElementById('admin-modal');
  const openBtn = document.getElementById('open-admin-btn');
  const closeBtn = document.getElementById('close-admin-btn');
  const bucketSelect = document.getElementById('admin-bucket-select');
  const form = document.getElementById('admin-publish-form');
  const statusEl = document.getElementById('admin-form-status');

  const extraWrap = document.getElementById('admin-extra-wrap');
  const extra1Label = document.getElementById('admin-extra1-label');
  const extra2Label = document.getElementById('admin-extra2-label');
  const extra1Input = document.getElementById('admin-extra1-input');
  const extra2Input = document.getElementById('admin-extra2-input');
  const metaLabel = document.getElementById('admin-meta-label');

  openBtn?.addEventListener('click', () => {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  });

  closeBtn?.addEventListener('click', () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  });

  bucketSelect?.addEventListener('change', () => {
    const val = bucketSelect.value;
    extraWrap.classList.add('hidden');
    if (val === 'articles') {
      metaLabel.textContent = 'Category';
    } else if (val === 'strategies') {
      metaLabel.textContent = 'Trading Pair (e.g. XAUUSD)';
      extraWrap.classList.remove('hidden');
      extra1Label.textContent = 'Directional Bias / Framework';
      extra1Input.placeholder = 'e.g. Bearish NY Killzone';
      extra2Label.textContent = 'Optional Tag';
      extra2Input.placeholder = 'Optional';
    } else if (val === 'quizzes') {
      metaLabel.textContent = 'Comma-Separated Options (A, B, C)';
      extraWrap.classList.remove('hidden');
      extra1Label.textContent = 'Correct Option Number (1-based)';
      extra1Input.placeholder = 'e.g. 2';
      extra2Label.textContent = 'Quiz Topic';
      extra2Input.placeholder = 'e.g. Liquidity';
    } else if (val === 'seminars') {
      metaLabel.textContent = 'Schedule (Date & Time UTC)';
      extraWrap.classList.remove('hidden');
      extra1Label.textContent = 'Zoom Registration / Room URL';
      extra1Input.placeholder = 'https://zoom.us/j/...';
      extra2Label.textContent = 'Host';
      extra2Input.placeholder = 'SLG Desk';
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const secret = document.getElementById('admin-secret-input').value.trim();
    const bucket = bucketSelect.value;
    const meta = document.getElementById('admin-meta-input').value.trim();
    const title = document.getElementById('admin-title-input').value.trim();
    const body = document.getElementById('admin-body-input').value.trim();
    const extra1 = extra1Input.value.trim();

    let payload = {};
    if (bucket === 'articles') {
      payload = { type: 'article', title, category: meta || 'Macro Briefing', body, author: 'SLG Admin Studio' };
    } else if (bucket === 'strategies') {
      payload = { type: 'strategy', title, pair: meta || 'XAUUSD', bias: extra1 || 'SMC Setup', notes: body };
    } else if (bucket === 'quizzes') {
      const options = meta.split(',').map((s) => s.trim()).filter(Boolean);
      const correctIndex = Math.max(0, (parseInt(extra1, 10) || 1) - 1);
      payload = { type: 'quiz', question: title, options, correctIndex, explanation: body };
    } else if (bucket === 'seminars') {
      payload = { type: 'seminar', title, schedule: meta || 'TBA UTC', zoomUrl: extra1, notes: body };
    }

    statusEl.textContent = 'Publishing...';
    statusEl.className = 'text-xs text-gold-300';

    try {
      const res = await fetch('/api/content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': secret
        },
        body: JSON.stringify({ bucket, payload })
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Publish failed');

      statusEl.textContent = `Published live! ID: ${result.item.id}`;
      statusEl.className = 'text-xs text-emerald-400';
      form.reset();
      await loadAcademyContent();
    } catch (err) {
      statusEl.textContent = err.message;
      statusEl.className = 'text-xs text-red-400';
    }
  });
}

// ======================================================
// 7. BOOTSTRAP PORTAL
// ======================================================
document.addEventListener('DOMContentLoaded', async () => {
  initClockAndAnimations();
  mountTradingViewTickerTape();
  mountTradingViewCalendar();
  loadTradingViewChart(activeTvSymbol);
  initAdminStudio();

  // Market filter tabs
  document.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab').forEach((t) => {
        t.classList.remove('btn-gold');
        t.classList.add('btn-outline-gold');
      });
      tab.classList.remove('btn-outline-gold');
      tab.classList.add('btn-gold');
      activeCategory = tab.getAttribute('data-cat');
      renderMarketsTable();
    });
  });

  // Quick TradingView switcher buttons
  document.querySelectorAll('.tv-quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      loadTradingViewChart(btn.getAttribute('data-tv'));
    });
  });

  // Manual Arbitrage Refresh
  document.getElementById('refresh-arb-btn')?.addEventListener('click', fetchArbitrage);

  // Initial Hydrations
  await Promise.all([hydrateRuntimeConfig(), fetchMarkets(), fetchArbitrage(), loadAcademyContent()]);
  connectCryptoWebSocket();

  // Automated Background Polling
  setInterval(fetchMarkets, 20000);
  setInterval(fetchArbitrage, 10000);
});
