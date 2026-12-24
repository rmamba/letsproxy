// In-memory fixed-window rate limiter.
//
// Good enough for a single instance. It is NOT shared across processes or
// containers, so behind a multi-instance load balancer each instance limits
// independently — for strict global limits, back this with Redis/Upstash.

type Window = { count: number; resetAt: number };

const buckets = new Map<string, Window>();
let lastSweep = 0;

function sweep(now: number) {
  // Occasionally drop expired windows so the map can't grow unbounded.
  if (now - lastSweep < 60_000 && buckets.size < 10_000) return;
  lastSweep = now;
  for (const [k, w] of buckets) {
    if (now >= w.resetAt) buckets.delete(k);
  }
}

export type RateResult = {
  ok: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
};

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateResult {
  const now = Date.now();
  sweep(now);

  let w = buckets.get(key);
  if (!w || now >= w.resetAt) {
    w = { count: 0, resetAt: now + windowMs };
    buckets.set(key, w);
  }
  w.count++;

  const ok = w.count <= limit;
  return {
    ok,
    limit,
    remaining: Math.max(0, limit - w.count),
    retryAfterSec: ok ? 0 : Math.ceil((w.resetAt - now) / 1000),
  };
}
