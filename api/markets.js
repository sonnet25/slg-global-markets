import { fetchJsonWithTimeout, sendJson } from './_lib/http.js';

// Quantitative Technical Analysis derived strictly from real OHLC closes
function calcEMA(values, period) {
  if (!values || values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcRSI(values, period = 14) {
  if (!values || values.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function deriveSignal(closes, changePct) {
  const rsi = calcRSI(closes, 14);
  const ema9 = calcEMA(closes, 9);
  const ema21 = calcEMA(closes, 21);

  if (rsi === null || ema9 === null || ema21 === null) {
    return {
      rsi: null,
      bias: changePct > 0.25 ? 'BULLISH' : changePct < -0.25 ? 'BEARISH' : 'NEUTRAL',
      signal: 'MONITOR'
    };
  }

  let score = 0;
  if (ema9 > ema21) score += 1;
  else if (ema9 < ema21) score -= 1;

  if (rsi >= 58 && rsi < 75) score += 1;
  else if (rsi <= 42 && rsi > 25) score -= 1;
  else if (rsi >= 75) score -= 0.5; // Overbought caution
  else if (rsi <= 25) score += 0.5; // Oversold bounce watch

  if (changePct > 0.5) score += 0.5;
  else if (changePct < -0.5) score -= 0.5;

  let signal = 'NEUTRAL';
  let bias = 'CONSOLIDATION';
  if (score >= 2) {
    signal = 'STRONG BUY';
    bias = 'BULLISH MOMENTUM';
  } else if (score >= 1) {
    signal = 'BUY';
    bias = 'BULLISH';
  } else if (score <= -2) {
    signal = 'STRONG SELL';
    bias = 'BEARISH MOMENTUM';
  } else if (score <= -1) {
    signal = 'SELL';
    bias = 'BEARISH';
  }

  return {
    rsi: Number(rsi.toFixed(1)),
    bias,
    signal
  };
}

const YAHOO_ASSETS = [
  // Forex
  { yahoo: 'EURUSD=X', symbol: 'EUR/USD', name: 'Euro / US Dollar', category: 'forex', tvSymbol: 'FX:EURUSD', decimals: 5 },
  { yahoo: 'GBPUSD=X', symbol: 'GBP/USD', name: 'British Pound / US Dollar', category: 'forex', tvSymbol: 'FX:GBPUSD', decimals: 5 },
  { yahoo: 'USDJPY=X', symbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', category: 'forex', tvSymbol: 'FX:USDJPY', decimals: 3 },
  { yahoo: 'AUDUSD=X', symbol: 'AUD/USD', name: 'Australian Dollar / US Dollar', category: 'forex', tvSymbol: 'FX:AUDUSD', decimals: 5 },
  // Commodities
  { yahoo: 'GC=F', symbol: 'XAUUSD', name: 'Gold Spot/Futures (COMEX)', category: 'commodities', tvSymbol: 'OANDA:XAUUSD', decimals: 2 },
  { yahoo: 'CL=F', symbol: 'USOIL', name: 'WTI Crude Oil', category: 'commodities', tvSymbol: 'TVC:USOIL', decimals: 2 },
  { yahoo: 'SI=F', symbol: 'XAGUSD', name: 'Silver Futures', category: 'commodities', tvSymbol: 'OANDA:XAGUSD', decimals: 3 },
  // Global Stocks & Indices
  { yahoo: '^GSPC', symbol: 'SPX500', name: 'S&P 500 Index', category: 'stocks', tvSymbol: 'FOREXCOM:SPXUSD', decimals: 2 },
  { yahoo: '^NDX', symbol: 'NAS100', name: 'NASDAQ 100 Index', category: 'stocks', tvSymbol: 'NASDAQ:NDX', decimals: 2 },
  { yahoo: 'NVDA', symbol: 'NVDA', name: 'NVIDIA Corp.', category: 'stocks', tvSymbol: 'NASDAQ:NVDA', decimals: 2 },
  { yahoo: 'AAPL', symbol: 'AAPL', name: 'Apple Inc.', category: 'stocks', tvSymbol: 'NASDAQ:AAPL', decimals: 2 },
  { yahoo: 'TSLA', symbol: 'TSLA', name: 'Tesla Inc.', category: 'stocks', tvSymbol: 'NASDAQ:TSLA', decimals: 2 }
];

const CRYPTO_ASSETS = [
  { binance: 'BTCUSDT', symbol: 'BTC/USDT', name: 'Bitcoin', tvSymbol: 'BINANCE:BTCUSDT', decimals: 2 },
  { binance: 'ETHUSDT', symbol: 'ETH/USDT', name: 'Ethereum', tvSymbol: 'BINANCE:ETHUSDT', decimals: 2 },
  { binance: 'SOLUSDT', symbol: 'SOL/USDT', name: 'Solana', tvSymbol: 'BINANCE:SOLUSDT', decimals: 2 },
  { binance: 'BNBUSDT', symbol: 'BNB/USDT', name: 'BNB', tvSymbol: 'BINANCE:BNBUSDT', decimals: 2 },
  { binance: 'XRPUSDT', symbol: 'XRP/USDT', name: 'Ripple XRP', tvSymbol: 'BINANCE:XRPUSDT', decimals: 4 }
];

async function fetchYahooAsset(asset) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(asset.yahoo)}?interval=1h&range=5d`;
  const { data } = await fetchJsonWithTimeout(url, {}, 4500);
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`No chart data for ${asset.symbol}`);

  const meta = result.meta;
  const rawCloses = result.indicators?.quote?.[0]?.close || [];
  const closes = rawCloses.filter((v) => typeof v === 'number' && Number.isFinite(v));

  const price = meta.regularMarketPrice ?? closes[closes.length - 1];
  const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? closes[0];

  if (!price || !prevClose) throw new Error(`Incomplete price data for ${asset.symbol}`);

  const changePct = ((price - prevClose) / prevClose) * 100;
  const analytics = deriveSignal(closes, changePct);

  return {
    symbol: asset.symbol,
    streamKey: asset.yahoo,
    name: asset.name,
    category: asset.category,
    tvSymbol: asset.tvSymbol,
    decimals: asset.decimals,
    price: Number(price),
    changePct: Number(changePct.toFixed(2)),
    volume: meta.regularMarketVolume || null,
    rsi: analytics.rsi,
    bias: analytics.bias,
    signal: analytics.signal,
    source: 'Yahoo Finance Real-Time'
  };
}

async function fetchCryptoAssets() {
  const symbolsParam = encodeURIComponent(JSON.stringify(CRYPTO_ASSETS.map((a) => a.binance)));
  const tickerPromise = fetchJsonWithTimeout(
    `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${symbolsParam}`,
    {},
    4500
  );

  // Fetch 1h candles in parallel for real RSI/EMA signal derivation
  const klinePromises = CRYPTO_ASSETS.map((asset) =>
    fetchJsonWithTimeout(
      `https://data-api.binance.vision/api/v3/klines?symbol=${asset.binance}&interval=1h&limit=36`,
      {},
      3500
    ).catch(() => null)
  );

  const [tickerRes, ...klinesRes] = await Promise.all([tickerPromise, ...klinePromises]);
  const tickerMap = new Map();
  for (const row of tickerRes.data || []) {
    tickerMap.set(row.symbol, row);
  }

  return CRYPTO_ASSETS.map((asset, idx) => {
    const ticker = tickerMap.get(asset.binance);
    if (!ticker) return null;

    const price = Number(ticker.lastPrice);
    const changePct = Number(ticker.priceChangePercent);
    const klinePayload = klinesRes[idx]?.data || [];
    const closes = klinePayload.map((k) => Number(k[4])).filter(Number.isFinite);
    const analytics = deriveSignal(closes, changePct);

    return {
      symbol: asset.symbol,
      streamKey: asset.binance,
      name: asset.name,
      category: 'crypto',
      tvSymbol: asset.tvSymbol,
      decimals: asset.decimals,
      price,
      changePct: Number(changePct.toFixed(2)),
      volume: Number(ticker.quoteVolume),
      rsi: analytics.rsi,
      bias: analytics.bias,
      signal: analytics.signal,
      source: 'Binance Institutional Feed'
    };
  }).filter(Boolean);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const yahooSettled = Promise.allSettled(YAHOO_ASSETS.map(fetchYahooAsset));
  const cryptoSettled = fetchCryptoAssets().catch((err) => ({ error: err.message }));

  const [yahooResults, cryptoData] = await Promise.all([yahooSettled, cryptoSettled]);

  const traditional = yahooResults
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value);

  const crypto = Array.isArray(cryptoData) ? cryptoData : [];
  const combined = [...crypto, ...traditional];

  return sendJson(
    res,
    200,
    {
      timestamp: new Date().toISOString(),
      count: combined.length,
      feeds: {
        cryptoOnline: crypto.length > 0,
        traditionalOnline: traditional.length > 0
      },
      assets: combined
    },
    10
  );
}
