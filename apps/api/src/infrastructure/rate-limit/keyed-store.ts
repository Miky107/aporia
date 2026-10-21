import { createHmac } from "node:crypto";
import type { RateLimitStore } from "../../ports/rate-limit.js";

/**
 * Wraps a rate-limit store so every bucket key is an HMAC of the logical key (ADR-041 decision a). The inner store, memory
 * or Postgres, only ever sees hex digests: no account id or client address is written to security.rate_limit_buckets.
 */
export function keyedRateLimitStore(inner: RateLimitStore, secret: string): RateLimitStore {
  return {
    take: (key, spec, nowMs) =>
      inner.take(createHmac("sha256", secret).update(key).digest("hex"), spec, nowMs),
  };
}
