import { eq } from "drizzle-orm";
import { learners } from "../../../schema/learner/learners";
import type { AporiaTx } from "../../_shared/scope";

// The learner row of an account (learner.learners.user_id). Needs app.user_id set, as the learners policy reads it.
export async function findLearnerId(tx: AporiaTx, userId: string): Promise<string | null> {
  const rows = await tx
    .select({ id: learners.id })
    .from(learners)
    .where(eq(learners.userId, userId));
  return rows[0]?.id ?? null;
}
