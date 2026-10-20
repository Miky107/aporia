import type { BucketSpec, RateLimitDecision, RateLimitStore } from "../../ports/rate-limit.js";

interface BucketState {
  readonly tokens: number;
  readonly updatedMs: number;
}

const DEFAULT_MAX_KEYS = 100_000;

function refilled(state: BucketState | undefined, spec: BucketSpec, nowMs: number): number {
  if (state === undefined) return spec.capacity;
  const elapsedSeconds = Math.max(0, nowMs - state.updatedMs) / 1000;
  return Math.min(spec.capacity, state.tokens + elapsedSeconds * spec.refillPerSecond);
}

/** In-process token buckets. Map insertion order doubles as the LRU order. */
export function createMemoryRateLimitStore(options: { readonly maxKeys?: number } = {}): RateLimitStore {
  const maxKeys = options.maxKeys ?? DEFAULT_MAX_KEYS;
  const buckets = new Map<string, BucketState>();

  function evictOverflow(): void {
    while (buckets.size > maxKeys) {
      const oldest = buckets.keys().next();
      if (oldest.done === true) return;
      buckets.delete(oldest.value);
    }
  }

  return {
    take(key, spec, nowMs): Promise<RateLimitDecision> {
      const available = refilled(buckets.get(key), spec, nowMs);
      const allowed = available >= 1;
      buckets.delete(key);
      buckets.set(key, { tokens: allowed ? available - 1 : available, updatedMs: nowMs });
      evictOverflow();
      const missing = allowed ? 0 : 1 - available;
      const retryAfterMs = allowed ? 0 : Math.ceil((missing / spec.refillPerSecond) * 1000);
      return Promise.resolve({ allowed, retryAfterMs });
    },
  };
}
