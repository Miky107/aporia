import type { BucketSpec, RateLimitDecision } from "../../ports/rate-limit.js";

export interface BucketState {
  readonly tokens: number;
  readonly updatedAtMs: number;
}

export interface BucketStep {
  readonly next: BucketState;
  readonly decision: RateLimitDecision;
}

/** A bucket that has never been taken from: full, stamped at `nowMs`. */
export function freshBucket(spec: BucketSpec, nowMs: number): BucketState {
  return { tokens: spec.capacity, updatedAtMs: nowMs };
}

/**
 * The token-bucket rule shared by every RateLimitStore. Refills lazily from the stored stamp (a negative elapsed time
 * refills nothing), takes one token when at least one is available, and stamps the state at `nowMs` either way.
 */
export function takeToken(state: BucketState, spec: BucketSpec, nowMs: number): BucketStep {
  const elapsedSeconds = Math.max(0, nowMs - state.updatedAtMs) / 1000;
  const available = Math.min(spec.capacity, state.tokens + elapsedSeconds * spec.refillPerSecond);
  const allowed = available >= 1;
  const missing = allowed ? 0 : 1 - available;
  const retryAfterMs = allowed ? 0 : Math.ceil((missing / spec.refillPerSecond) * 1000);
  return {
    next: { tokens: allowed ? available - 1 : available, updatedAtMs: nowMs },
    decision: { allowed, retryAfterMs },
  };
}
