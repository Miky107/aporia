import { and, desc, eq, lt } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { invocations } from "../../../schema/ai/invocations";
import { requireRow } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { LIMITS } from "../../_shared/validation";
import type { AiInvocationRepository, Invocation } from "../../ports/ai-invocation-repository";

type InvocationRow = typeof invocations.$inferSelect;

export function toInvocation(row: InvocationRow): Invocation {
  const { id, learnerId, createdAt, ...rest } = row;
  return { ...rest, id, learnerId, createdAt };
}

export function createDrizzleAiInvocationRepository(db: AporiaDriverDb): AiInvocationRepository {
  return {
    record: (learnerId, input) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .insert(invocations)
          .values({ ...input, learnerId })
          .returning();
        return toInvocation(requireRow(rows, "invocation"));
      }),

    listRecent: (learnerId, limit, before) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const filters = [eq(invocations.learnerId, learnerId)];
        if (before !== undefined) {
          filters.push(lt(invocations.createdAt, before));
        }
        const rows = await tx
          .select()
          .from(invocations)
          .where(and(...filters))
          .orderBy(desc(invocations.createdAt))
          .limit(Math.min(LIMITS.listPage, Math.max(1, Math.trunc(limit))));
        return rows.map(toInvocation);
      }),
  };
}
