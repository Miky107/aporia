export interface RateLimitBucketState {
  readonly tokens: number;
  readonly updatedAtMs: number;
}

export interface RateLimitBucketStep<T> {
  readonly next: RateLimitBucketState;
  readonly result: T;
}

// Not user-scoped: rows are keyed by opaque bucket keys and carry no RLS. Keys must not hold raw personal data.
export interface RateLimitBucketRepository {
  // Runs `step` on the locked state of `key`, creating the row from `initial` when the key is new, then stores
  // `next`. `step` must be pure and synchronous: it runs inside a transaction while the row lock is held.
  update<T>(
    key: string,
    initial: RateLimitBucketState,
    step: (current: RateLimitBucketState) => RateLimitBucketStep<T>,
  ): Promise<T>;
  // Deletes buckets whose last update is before `cutoffMs` and returns how many were deleted.
  pruneUpdatedBefore(cutoffMs: number): Promise<number>;
}
