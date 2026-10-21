import {
  type AporiaDriverDb,
  createDrizzleRateLimitBucketRepository,
  createDrizzleRetentionRepository,
} from "@aporia/db";
import type { RetentionStore } from "../../ports/retention.js";

/** Cross-owner retention over Postgres. The reads and deletes run as SECURITY DEFINER functions (migration 0011). */
export function createDbRetentionStore(db: AporiaDriverDb): RetentionStore {
  const retention = createDrizzleRetentionRepository(db);
  const buckets = createDrizzleRateLimitBucketRepository(db);
  return {
    purgeAiInvocationsBefore: (cutoff) => retention.purgeAiInvocationsBefore(cutoff),
    listExpiredExports: (now, limit) => retention.listExpiredExports(now, limit),
    pruneRateLimitBuckets: (cutoffMs) => buckets.pruneUpdatedBefore(cutoffMs),
  };
}
