export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BROKER_BRAND_COLORS = {
  exness: 'from-amber-500/20 to-yellow-900/10 border-amber-400/30',
  pepperstone: 'from-orange-500/20 to-red-900/10 border-orange-400/30',
  binance: 'from-yellow-400/20 to-amber-900/10 border-yellow-400/30',
  mexc: 'from-emerald-500/20 to-teal-900/10 border-emerald-400/30',
  gateio: 'from-cyan-500/20 to-blue-900/10 border-cyan-400/30',
  bitget: 'from-sky-400/20 to-cyan-900/10 border-sky-400/30',
  tradingview: 'from-blue-500/20 to-indigo-900/10 border-blue-400/30',
  mt5: 'from-lime-500/20 to-emerald-900/10 border-lime-400/30',
  ctrader: 'from-red-500/20 to-rose-900/10 border-red-400/30',
  forexfactory: 'from-amber-400/20 to-stone-900/10 border-amber-300/30'
};

export async function hydrateRuntimeConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) throw new Error('Config fetch failed');
    const cfg = await res.json();

    // 1. Render Broker & Platform Cards strictly using ENV URLs
    const brokersGrid = document.getElementById('brokers-grid');
    if (brokersGrid && Array.isArray(cfg.brokers)) {
      brokersGrid.innerHTML = cfg.brokers
        .map((broker) => {
          const hasUrl = Boolean(broker.url && broker.url.startsWith('http'));
          const accent = BROKER_BRAND_COLORS[broker.id] || 'from-gold-500/20 to-black border-gold-500/30';
          const tag = hasUrl ? 'Official Portal ↗' : 'Set ENV URL';

          return `
            <a
              href="${hasUrl ? escapeHTML(broker.url) : '#brokers'}"
              ${hasUrl ? 'target="_blank" rel="noopener noreferrer"' : ''}
              data-broker-configured="${hasUrl}"
              class="broker-card glass-card group flex flex-col justify-between rounded-2xl bg-gradient-to-br ${accent} p-5 transition"
              ${!hasUrl ? 'title="Configure REF_' + broker.id.toUpperCase() + '_URL in Vercel Environment Variables"' : ''}
            >
              <div>
                <div class="flex items-center justify-between">
                  <span class="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/60 font-display text-xs font-bold text-gold-300">
                    ${escapeHTML(broker.name.slice(0, 2).toUpperCase())}
                  </span>
                  <span class="rounded-full border border-white/10 bg-black/50 px-2.5 py-0.5 text-[10px] font-semibold ${hasUrl ? 'text-emerald-300' : 'text-zinc-500'}">
                    ${tag}
                  </span>
                </div>
                <h3 class="mt-4 text-base font-bold text-white group-hover:text-gold-300">${escapeHTML(broker.name)}</h3>
                <p class="mt-1 text-xs text-zinc-400">${escapeHTML(broker.category)}</p>
              </div>
              <div class="mt-4 border-t border-white/10 pt-3 text-[11px] font-semibold text-gold-400">
                ${escapeHTML(broker.badge)}
              </div>
            </a>
          `;
        })
        .join('');

      // Wire Forex Factory header link in Economic Calendar panel
      const ff = cfg.brokers.find((b) => b.id === 'forexfactory');
      const ffLink = document.getElementById('ff-direct-link');
      if (ffLink && ff?.url) {
        ffLink.href = ff.url;
      } else if (ffLink) {
        ffLink.addEventListener('click', (e) => {
          e.preventDefault();
          alert('Configure REF_FOREX_FACTORY_URL in your Vercel .env variables.');
        });
      }
    }

    // 2. Render Founder Section from ENV
    const f = cfg.founder || {};
    const nameEl = document.getElementById('founder-name');
    const titleEl = document.getElementById('founder-title');
    const bioEl = document.getElementById('founder-bio');
    const letterEl = document.getElementById('founder-letter');
    const avatarWrap = document.getElementById('founder-avatar-wrap');

    if (nameEl) nameEl.textContent = f.name || 'Founder Profile (Configure FOUNDER_NAME)';
    if (titleEl) titleEl.textContent = f.title || 'Founder & Chief Strategist';
    if (bioEl) {
      bioEl.textContent =
        f.bio || 'Set FOUNDER_BIO in Vercel Environment Variables to display your executive biography.';
    }
    if (avatarWrap && f.imageUrl) {
      avatarWrap.innerHTML = `<img src="${escapeHTML(f.imageUrl)}" alt="${escapeHTML(f.name || 'Founder')}" class="h-full w-full object-cover" />`;
    }
    if (letterEl) {
      if (f.letter) {
        letterEl.innerHTML = f.letter
          .split('\n')
          .filter(Boolean)
          .map((p) => `<p>${escapeHTML(p)}</p>`)
          .join('');
      } else {
        letterEl.innerHTML = `
          <p>Welcome to SLG Global Markets. Our mission is to equip independent traders with institutional-grade market scanning, cross-venue arbitrage visibility, and rule-based Smart Money execution frameworks.</p>
          <p class="text-xs text-zinc-500">Tip: Set <code>FOUNDER_LETTER</code> in your Vercel Environment Variables to customize this welcome message.</p>
        `;
      }
    }

    // 3. Render Social Links & Contact Email from ENV
    const socialsWrap = document.getElementById('footer-socials');
    const contactEl = document.getElementById('footer-contact');
    const s = cfg.socials || {};

    if (socialsWrap) {
      const items = [
        { label: 'Telegram', url: s.telegram },
        { label: 'X / Twitter', url: s.twitter },
        { label: 'YouTube', url: s.youtube },
        { label: 'Discord', url: s.discord }
      ].filter((item) => item.url && item.url.startsWith('http'));

      socialsWrap.innerHTML = items.length
        ? items
            .map(
              (item) =>
                `<a href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer" class="btn-outline-gold rounded-lg px-3 py-1.5 text-xs font-semibold">${escapeHTML(item.label)} ↗</a>`
            )
            .join('')
        : '<span class="text-xs text-zinc-500">Configure SOCIAL_*_URL variables in .env</span>';
    }

    if (contactEl) {
      contactEl.textContent = s.email
        ? `Desk Contact: ${s.email}`
        : 'Configure CONTACT_EMAIL in .env';
    }

    // 4. CMS Status indicator
    const cmsStatus = document.getElementById('stat-cms-status');
    if (cmsStatus) {
      cmsStatus.textContent = cfg.features?.telegramBotConfigured ? 'BOT ONLINE' : 'WEB STUDIO';
    }
  } catch (err) {
    console.error('Runtime config error:', err);
  }
}
