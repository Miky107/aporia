export interface LockoutPolicy {
  /** Failures tolerated before the first lock. */
  readonly threshold: number;
  readonly baseMs: number;
  readonly maxMs: number;
  /** Bound on tracked keys; the oldest insertion is evicted first. */
  readonly maxEntries: number;
}

export const DEFAULT_LOCKOUT_POLICY: LockoutPolicy = {
  threshold: 5,
  baseMs: 30_000,
  maxMs: 3_600_000,
  maxEntries: 10_000,
};

export interface FailureTracker {
  /** Remaining lock in milliseconds, or undefined when the key may proceed. */
  check(key: string, nowMs: number): number | undefined;
  /** Records a failure and returns the lock applied in milliseconds (0 while under the threshold). */
  recordFailure(key: string, nowMs: number): number;
  reset(key: string): void;
}

interface Entry {
  failures: number;
  lockedUntilMs: number;
}

function lockFor(policy: LockoutPolicy, failures: number): number {
  if (failures < policy.threshold) return 0;
  const exponent = failures - policy.threshold;
  return Math.min(policy.baseMs * 2 ** exponent, policy.maxMs);
}

/** In-memory exponential backoff per key (account or IP). Single process only; see ADR-037 open points. */
export function createFailureTracker(
  policy: LockoutPolicy = DEFAULT_LOCKOUT_POLICY,
): FailureTracker {
  const entries = new Map<string, Entry>();

  function remember(key: string, entry: Entry): void {
    entries.delete(key);
    entries.set(key, entry);
    if (entries.size > policy.maxEntries) {
      const oldest = entries.keys().next();
      if (oldest.value !== undefined) entries.delete(oldest.value);
    }
  }

  return {
    check(key, nowMs) {
      const entry = entries.get(key);
      if (entry === undefined || entry.lockedUntilMs <= nowMs) return undefined;
      return entry.lockedUntilMs - nowMs;
    },
    recordFailure(key, nowMs) {
      const previous = entries.get(key);
      const failures = (previous?.failures ?? 0) + 1;
      const lockMs = lockFor(policy, failures);
      remember(key, { failures, lockedUntilMs: lockMs === 0 ? 0 : nowMs + lockMs });
      return lockMs;
    },
    reset(key) {
      entries.delete(key);
    },
  };
}
