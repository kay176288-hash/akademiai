interface BucketEntry {
  count: number;
  resetAtMs: number;
}

const buckets = new Map<string, BucketEntry>();
let lastSweepMs = 0;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Lightweight per-isolate sliding-window rate limiter keyed by (scope, uid).
 * Protects upstream AI quotas, R2 write volume, and TURN token generation from bursts.
 */
export function checkRateLimit(
  scope: string,
  uid: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();

  if (now - lastSweepMs > 60_000 && buckets.size > 500) {
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAtMs <= now) buckets.delete(key);
    }
    lastSweepMs = now;
  }

  const key = `${scope}:${uid}`;
  const current = buckets.get(key);

  if (!current || current.resetAtMs <= now) {
    buckets.set(key, { count: 1, resetAtMs: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0,
    };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAtMs - now) / 1000)),
    };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    retryAfterSeconds: 0,
  };
}
