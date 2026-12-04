export async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 4500) {
  const start = Date.now();
  const response = await fetch(url, {
    ...options,
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; SLGMarketsTerminal/1.0)',
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  }

  const data = await response.json();
  return { data, latencyMs: Date.now() - start };
}

export function sendJson(res, statusCode, payload, cacheSeconds = 0) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (cacheSeconds > 0) {
    res.setHeader('Cache-Control', `s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}`);
  } else {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
  }
  return res.status(statusCode).json(payload);
}
