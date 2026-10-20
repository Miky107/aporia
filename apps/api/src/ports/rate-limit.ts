export interface BucketSpec {
  readonly capacity: number;
  readonly refillPerSecond: number;
}

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly retryAfterMs: number;
}

export interface RateLimitStore {
  /** Takes one token from the bucket identified by `key`, refilling lazily from `nowMs`. */
  take(key: string, spec: BucketSpec, nowMs: number): Promise<RateLimitDecision>;
}
