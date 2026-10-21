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

// Sibling of withLearnerScope for the auth.* tables, which are scoped by account (app.user_id, ADR-037 section 8).
export function withUserScope<T>(
  db: AporiaDb,
  userId: string,
  work: (tx: AporiaTx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.user_id', ${userId}, true)`);
    return work(tx);
  });
}
