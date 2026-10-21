import { eq, lt } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { rateLimitBuckets } from "../../../schema/security/privacy";
import type {
  RateLimitBucketRepository,
  RateLimitBucketState,
} from "../../ports/rate-limit-bucket-repository";

// Insert-if-absent, then lock the row (SELECT ... FOR UPDATE), apply the step and write back. Concurrent callers on the
// same key serialise on the row lock, so a step that checks the stored state cannot race another instance.
export function createDrizzleRateLimitBucketRepository(
  db: AporiaDriverDb,
): RateLimitBucketRepository {
  return {
    update: (key, initial, step) =>
      db.transaction(async (tx) => {
        await tx
          .insert(rateLimitBuckets)
          .values({ key, tokens: initial.tokens, updatedAtMs: initial.updatedAtMs })
          .onConflictDoNothing({ target: rateLimitBuckets.key });
        const rows = await tx
          .select({ tokens: rateLimitBuckets.tokens, updatedAtMs: rateLimitBuckets.updatedAtMs })
          .from(rateLimitBuckets)
          .where(eq(rateLimitBuckets.key, key))
          .for("update");
        const row = rows[0];
        if (row === undefined) throw new Error("rate limit bucket row is missing after insert");
        const current: RateLimitBucketState = row;
        const { next, result } = step(current);
        await tx
          .update(rateLimitBuckets)
          .set({ tokens: next.tokens, updatedAtMs: next.updatedAtMs })
          .where(eq(rateLimitBuckets.key, key));
        return result;
      }),

    pruneUpdatedBefore: async (cutoffMs) => {
      const deleted = await db
        .delete(rateLimitBuckets)
        .where(lt(rateLimitBuckets.updatedAtMs, cutoffMs))
        .returning({ key: rateLimitBuckets.key });
      return deleted.length;
    },
  };
}
