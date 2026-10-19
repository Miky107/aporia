import { sql } from "drizzle-orm";
import type { AporiaDb } from "../../client";

export type AporiaTx = Parameters<Parameters<AporiaDb["transaction"]>[0]>[0];

// Runs work in one transaction with app.learner_id set, so RLS policies see the learner.
// set_config(..., true) is transaction-local and never leaks to pooled connections.
export function withLearnerScope<T>(
  db: AporiaDb,
  learnerId: string,
  work: (tx: AporiaTx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.learner_id', ${learnerId}, true)`);
    return work(tx);
  });
}
