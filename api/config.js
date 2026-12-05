import { sendJson } from './_lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const env = process.env;

  const brokers = [
    {
      id: 'exness',
      name: 'Exness',
      category: 'Multi-Asset & Raw Spread FX',
      badge: 'Zero Spread / Instant WD',
      url: env.REF_EXNESS_URL || null
    },
    {
      id: 'pepperstone',
      name: 'Pepperstone',
      category: 'Tier-1 ECN / Razor Execution',
      badge: 'cTrader & MT5 Ready',
      url: env.REF_PEPPERSTONE_URL || null
    },
    {
      id: 'binance',
      name: 'Binance',
      category: 'Global Crypto Liquidity #1',
      badge: 'Spot & Futures',
      url: env.REF_BINANCE_URL || null
    },
    {
      id: 'mexc',
      name: 'MEXC',
      category: 'Zero Maker Fee Liquidity',
      badge: 'Altcoin & Perps',
      url: env.REF_MEXC_URL || null
    },
    {
      id: 'gateio',
      name: 'Gate.io',
      category: 'Deep Orderbook & Early Listings',
      badge: '1700+ Pairs',
      url: env.REF_GATEIO_URL || null
    },
    {
      id: 'bitget',
      name: 'Bitget',
      category: 'Copy Trading & Futures Desk',
      badge: 'Institutional API',
      url: env.REF_BITGET_URL || null
    },
    {
      id: 'tradingview',
      name: 'TradingView',
      category: 'Institutional Charting Terminal',
      badge: 'Pine Script & Alerts',
      url: env.REF_TRADINGVIEW_URL || null
    },
    {
      id: 'mt5',
      name: 'MetaTrader 5',
      category: 'Algorithmic FX & CFD Engine',
      badge: 'MQL5 Terminal',
      url: env.REF_MT5_URL || null
    },
    {
      id: 'ctrader',
      name: 'cTrader',
      category: 'True STP Depth of Market',
      badge: 'Level II Pricing',
      url: env.REF_CTRADER_URL || null
    },
    {
      id: 'forexfactory',
      name: 'Forex Factory',
      category: 'Macro Economic Calendar',
      badge: 'High-Impact News',
      url: env.REF_FOREX_FACTORY_URL || null
    }
  ];

  return sendJson(
    res,
    200,
    {
      brand: 'SLG Global Markets',
      ticker: 'SLG',
      brokers,
      founder: {
        name: env.FOUNDER_NAME || null,
        title: env.FOUNDER_TITLE || null,
        imageUrl: env.FOUNDER_IMAGE_URL || null,
        bio: env.FOUNDER_BIO || null,
        letter: env.FOUNDER_LETTER || null
      },
      socials: {
        telegram: env.SOCIAL_TELEGRAM_URL || null,
        twitter: env.SOCIAL_TWITTER_URL || null,
        youtube: env.SOCIAL_YOUTUBE_URL || null,
        discord: env.SOCIAL_DISCORD_URL || null,
        email: env.CONTACT_EMAIL || null
      },
      features: {
        telegramBotConfigured: Boolean(env.TELEGRAM_BOT_TOKEN && env.ADMIN_CHAT_ID),
        adminPanelConfigured: Boolean(env.ADMIN_PANEL_SECRET)
      }
    },
    15
  );
}
