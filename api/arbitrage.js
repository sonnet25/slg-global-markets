import { fetchJsonWithTimeout, sendJson } from './_lib/http.js';

const TARGET_PAIRS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'XRPUSDT',
  'BNBUSDT',
  'AVAXUSDT',
  'LINKUSDT',
  'DOGEUSDT'
];

const EST_TOTAL_FEE_PCT = 0.10; // Combined conservative 0.05% + 0.05% execution fee assumption

function normalizeSymbol(raw) {
  return String(raw || '').replace(/[-_/]/g, '').toUpperCase();
}

async function fetchBinanceBooks() {
  const { data, latencyMs } = await fetchJsonWithTimeout(
    'https://data-api.binance.vision/api/v3/ticker/bookTicker',
    {},
    3500
  );
  const map = {};
  for (const item of data || []) {
    const sym = normalizeSymbol(item.symbol);
    if (TARGET_PAIRS.includes(sym)) {
      map[sym] = { bid: Number(item.bidPrice), ask: Number(item.askPrice) };
    }
  }
  return { exchange: 'Binance', latencyMs, pairs: map };
}

async function fetchBybitBooks() {
  const { data, latencyMs } = await fetchJsonWithTimeout(
    'https://api.bybit.com/v5/market/tickers?category=spot',
    {},
    3500
  );
  const map = {};
  for (const item of data?.result?.list || []) {
    const sym = normalizeSymbol(item.symbol);
    if (TARGET_PAIRS.includes(sym)) {
      map[sym] = { bid: Number(item.bid1Price), ask: Number(item.ask1Price) };
    }
  }
  return { exchange: 'Bybit', latencyMs, pairs: map };
}

async function fetchOkxBooks() {
  const { data, latencyMs } = await fetchJsonWithTimeout(
    'https://www.okx.com/api/v5/market/tickers?instType=SPOT',
    {},
    3500
  );
  const map = {};
  for (const item of data?.data || []) {
    const sym = normalizeSymbol(item.instId);
    if (TARGET_PAIRS.includes(sym)) {
      map[sym] = { bid: Number(item.bidPx), ask: Number(item.askPx) };
    }
  }
  return { exchange: 'OKX', latencyMs, pairs: map };
}

async function fetchMexcBooks() {
  const { data, latencyMs } = await fetchJsonWithTimeout(
    'https://api.mexc.com/api/v3/ticker/bookTicker',
    {},
    3500
  );
  const map = {};
  for (const item of data || []) {
    const sym = normalizeSymbol(item.symbol);
    if (TARGET_PAIRS.includes(sym)) {
      map[sym] = { bid: Number(item.bidPrice), ask: Number(item.askPrice) };
    }
  }
  return { exchange: 'MEXC', latencyMs, pairs: map };
}

async function fetchGateBooks() {
  const { data, latencyMs } = await fetchJsonWithTimeout(
    'https://api.gateio.ws/api/v4/spot/tickers',
    {},
    3800
  );
  const map = {};
  for (const item of data || []) {
    const sym = normalizeSymbol(item.currency_pair);
    if (TARGET_PAIRS.includes(sym)) {
      map[sym] = { bid: Number(item.highest_bid), ask: Number(item.lowest_ask) };
    }
  }
  return { exchange: 'Gate.io', latencyMs, pairs: map };
}

async function fetchBitgetBooks() {
  const { data, latencyMs } = await fetchJsonWithTimeout(
    'https://api.bitget.com/api/v2/spot/market/tickers',
    {},
    3800
  );
  const map = {};
  for (const item of data?.data || []) {
    const sym = normalizeSymbol(item.symbol);
    if (TARGET_PAIRS.includes(sym)) {
      map[sym] = { bid: Number(item.bidPr), ask: Number(item.askPr) };
    }
  }
  return { exchange: 'Bitget', latencyMs, pairs: map };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const scanners = [
    { name: 'Binance', fn: fetchBinanceBooks },
    { name: 'Bybit', fn: fetchBybitBooks },
    { name: 'OKX', fn: fetchOkxBooks },
    { name: 'MEXC', fn: fetchMexcBooks },
    { name: 'Gate.io', fn: fetchGateBooks },
    { name: 'Bitget', fn: fetchBitgetBooks }
  ];

  const results = await Promise.allSettled(scanners.map((s) => s.fn()));

  const venueStatus = [];
  const onlineVenues = [];

  results.forEach((result, idx) => {
    const venueName = scanners[idx].name;
    if (result.status === 'fulfilled') {
      venueStatus.push({ exchange: venueName, status: 'ONLINE', latencyMs: result.value.latencyMs });
      onlineVenues.push(result.value);
    } else {
      venueStatus.push({ exchange: venueName, status: 'TIMEOUT', latencyMs: null });
    }
  });

  const opportunities = [];

  for (const sym of TARGET_PAIRS) {
    const quotes = [];
    for (const venue of onlineVenues) {
      const q = venue.pairs[sym];
      if (q && q.bid > 0 && q.ask > 0 && q.ask >= q.bid * 0.95) {
        quotes.push({ exchange: venue.exchange, bid: q.bid, ask: q.ask });
      }
    }

    if (quotes.length < 2) continue;

    // Lowest Ask = cheapest venue to Buy; Highest Bid = highest venue to Sell
    let buyVenue = quotes[0];
    let sellVenue = quotes[0];

    for (const q of quotes) {
      if (q.ask < buyVenue.ask) buyVenue = q;
      if (q.bid > sellVenue.bid) sellVenue = q;
    }

    // Avoid comparing same venue unless crossed book exists
    const grossSpreadPct = ((sellVenue.bid - buyVenue.ask) / buyVenue.ask) * 100;
    const netSpreadPct = grossSpreadPct - EST_TOTAL_FEE_PCT;

    let signal = 'SPREAD MONITOR';
    if (netSpreadPct > 0.05) signal = 'ARB EXECUTE';
    else if (grossSpreadPct > 0.02) signal = 'CROSS-BOOK WATCH';

    opportunities.push({
      pair: sym.replace('USDT', '/USDT'),
      buyVenue: buyVenue.exchange,
      buyAsk: buyVenue.ask,
      sellVenue: sellVenue.exchange,
      sellBid: sellVenue.bid,
      grossSpreadPct: Number(grossSpreadPct.toFixed(4)),
      netSpreadPct: Number(netSpreadPct.toFixed(4)),
      venuesScanned: quotes.length,
      signal
    });
  }

  // Sort highest gross spread first
  opportunities.sort((a, b) => b.grossSpreadPct - a.grossSpreadPct);

  return sendJson(res, 200, {
    timestamp: new Date().toISOString(),
    feeAssumptionPct: EST_TOTAL_FEE_PCT,
    venues: venueStatus,
    opportunities
  });
}
