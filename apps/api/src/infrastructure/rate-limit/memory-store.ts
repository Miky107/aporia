import type { RateLimitStore } from "../../ports/rate-limit.js";
import { freshBucket, takeToken, type BucketState } from "./token-bucket.js";

const DEFAULT_MAX_KEYS = 100_000;

/** In-process token buckets. Map insertion order doubles as the LRU order. */
export function createMemoryRateLimitStore(
  options: { readonly maxKeys?: number } = {},
): RateLimitStore {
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
    take(key, spec, nowMs) {
      const current = buckets.get(key) ?? freshBucket(spec, nowMs);
      const { next, decision } = takeToken(current, spec, nowMs);
      buckets.delete(key);
      buckets.set(key, next);
      evictOverflow();
      return Promise.resolve(decision);
    },
  };
}
