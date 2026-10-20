import type { AporiaDb } from "@aporia/db";
import { sql } from "drizzle-orm";

export type LearnerTx = Parameters<Parameters<AporiaDb["transaction"]>[0]>[0];

/** One transaction with `app.learner_id` set (transaction-local), so RLS policies see the learner. */
export function withLearnerScope<T>(db: AporiaDb, learnerId: string, work: (tx: LearnerTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.learner_id', ${learnerId}, true)`);
    return work(tx);
  });
}
