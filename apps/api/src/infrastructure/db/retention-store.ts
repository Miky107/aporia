import {
  type AporiaClient,
  createDrizzleRateLimitBucketRepository,
  createDrizzleRetentionRepository,
} from "@aporia/db";
import type { RetentionStore } from "../../ports/retention.js";

/** Cross-owner retention over Postgres. The reads and deletes run as SECURITY DEFINER functions (migration 0011). */
export function createDbRetentionStore(client: Pick<AporiaClient, "db">): RetentionStore {
  const retention = createDrizzleRetentionRepository(client.db);
  const buckets = createDrizzleRateLimitBucketRepository(client.db);
  return {
    purgeAiInvocationsBefore: (cutoff) => retention.purgeAiInvocationsBefore(cutoff),
    listExpiredExports: (now, limit) => retention.listExpiredExports(now, limit),
    pruneRateLimitBuckets: (cutoffMs) => buckets.pruneUpdatedBefore(cutoffMs),
  };
}
