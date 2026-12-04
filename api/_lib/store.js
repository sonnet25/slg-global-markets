const CONTENT_KEY = 'slg:community:content:v1';

const DEFAULT_CONTENT = {
  articles: [
    {
      id: 'smc-liq-01',
      type: 'article',
      title: 'Institutional Liquidity Sweeps & Inducement Traps',
      category: 'SMC / Market Structure',
      body: 'Before genuine expansion occurs during London or New York Killzones, smart money frequently engineers an internal swing high/low sweep to harvest retail stop liquidity before executing directional order flow.',
      author: 'SLG Research Desk',
      createdAt: '2026-12-01T08:00:00.000Z'
    }
  ],
  strategies: [
    {
      id: 'ict-ny-01',
      type: 'strategy',
      title: 'NY Open Silver Bullet FVG Continuation',
      pair: 'XAUUSD / NAS100',
      bias: 'ICT Killzone Framework',
      notes: 'Wait for 10:00–11:00 EST liquidity sweep of prior session high/low, confirm 1m/5m Market Structure Shift (MSS) with displacement, and execute limit entry at the 50% Consequent Encroachment of the newly formed Fair Value Gap.',
      createdAt: '2026-12-02T14:30:00.000Z'
    }
  ],
  quizzes: [
    {
      id: 'quiz-fvg-01',
      type: 'quiz',
      question: 'In Smart Money Concepts (SMC), what defines a valid institutional Break of Structure (BOS) vs. a liquidity sweep?',
      options: [
        'A wick piercing the prior swing level without a candle close',
        'A decisive candle body close beyond the structural swing point with displacement',
        'Any 5-minute RSI crossing above 70'
      ],
      correctIndex: 1,
      explanation: 'A genuine BOS requires displacement and a full candle body close beyond the structural high/low. A wick-only pierce typically signals a stop-hunt or liquidity sweep.',
      createdAt: '2026-12-03T10:00:00.000Z'
    }
  ],
  seminars: [
    {
      id: 'sem-weekly-01',
      type: 'seminar',
      title: 'Weekly Institutional Order Flow & Cross-Venue Arbitrage Briefing',
      schedule: 'Every Sunday · 18:00 UTC',
      zoomUrl: '',
      notes: 'Live multi-asset chart breakdown covering DXY, XAUUSD, BTCUSDT liquidity pools and live arbitrage spread mechanics.',
      createdAt: '2026-12-04T09:00:00.000Z'
    }
  ]
};

// Ephemeral fallback store when Upstash Redis is not configured
let memoryStore = structuredClone(DEFAULT_CONTENT);

function hasRedis() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function redisCommand(commandArgs) {
  const url = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs),
    signal: AbortSignal.timeout(4000)
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}`);
  return res.json();
}

export async function getAllContent() {
  if (!hasRedis()) {
    return { data: memoryStore, persistence: 'memory-ephemeral' };
  }
  try {
    const result = await redisCommand(['GET', CONTENT_KEY]);
    if (!result.result) {
      await redisCommand(['SET', CONTENT_KEY, JSON.stringify(DEFAULT_CONTENT)]);
      return { data: structuredClone(DEFAULT_CONTENT), persistence: 'upstash-redis' };
    }
    const parsed = JSON.parse(result.result);
    return {
      data: {
        articles: parsed.articles || [],
        strategies: parsed.strategies || [],
        quizzes: parsed.quizzes || [],
        seminars: parsed.seminars || []
      },
      persistence: 'upstash-redis'
    };
  } catch (err) {
    console.error('Redis read fallback:', err.message);
    return { data: memoryStore, persistence: 'memory-fallback' };
  }
}

export async function saveAllContent(nextData) {
  memoryStore = nextData;
  if (!hasRedis()) return 'memory-ephemeral';
  await redisCommand(['SET', CONTENT_KEY, JSON.stringify(nextData)]);
  return 'upstash-redis';
}

export async function addContentItem(bucket, item) {
  const { data } = await getAllContent();
  if (!data[bucket]) throw new Error(`Invalid bucket: ${bucket}`);
  const enriched = {
    id: `${bucket.slice(0, 3)}-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    ...item
  };
  data[bucket].unshift(enriched);
  // Keep lists crisp and bounded
  data[bucket] = data[bucket].slice(0, 30);
  const persistence = await saveAllContent(data);
  return { item: enriched, persistence };
}

export async function deleteContentItem(id) {
  const { data } = await getAllContent();
  let removed = false;
  for (const key of ['articles', 'strategies', 'quizzes', 'seminars']) {
    const before = data[key].length;
    data[key] = data[key].filter((entry) => entry.id !== id);
    if (data[key].length !== before) removed = true;
  }
  if (removed) {
    await saveAllContent(data);
  }
  return removed;
}
