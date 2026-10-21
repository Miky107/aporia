/*
 * PostgreSQL RateLimitStore over security.rate_limit_buckets (migration 0011), so every API instance shares one budget per
 * key. Each take runs in a transaction that locks the key's row, so concurrent takes from any instance serialise and
 * cannot both spend the last token. Time comes from the caller's nowMs, never from the database clock, so the rule
 * matches the memory store exactly.
 *
 * Privacy: the table is not user-scoped. It has no RLS, holds one row per opaque bucket key, and is pruned by the
 * retention job through pruneUpdatedBefore. Keys must not contain raw personal data (no raw client IP addresses, account
 * ids or emails). Callers hash or pseudonymise the subject before it becomes part of the key.
 */
import { createDrizzleRateLimitBucketRepository, type AporiaDriverDb } from "@aporia/db";
import type { RateLimitStore } from "../../ports/rate-limit.js";
import { freshBucket, takeToken } from "./token-bucket.js";

export interface PostgresRateLimitStore extends RateLimitStore {
  /** Deletes buckets not updated since `cutoffMs` and returns how many were deleted. Called by the retention job. */
  pruneUpdatedBefore(cutoffMs: number): Promise<number>;
}

export function createPostgresRateLimitStore(db: AporiaDriverDb): PostgresRateLimitStore {
  const buckets = createDrizzleRateLimitBucketRepository(db);
  return {
    take: (key, spec, nowMs) =>
      buckets.update(key, freshBucket(spec, nowMs), (current) => {
        const { next, decision } = takeToken(current, spec, nowMs);
        return { next, result: decision };
      }),
    pruneUpdatedBefore: (cutoffMs) => buckets.pruneUpdatedBefore(cutoffMs),
  };
}
