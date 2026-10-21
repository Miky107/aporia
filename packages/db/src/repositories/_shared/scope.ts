import { sql } from "drizzle-orm";
import type { AporiaDriverDb, AporiaTx } from "../../driver/aporia-db";

export type { AporiaTx };

// Both helpers run work in one transaction, switch to aporia_app and set the scope setting, so RLS policies apply.
// SET LOCAL ROLE is required on PGlite (its only user is a superuser, which bypasses RLS) and is a no-op for the
// login roles that already inherit aporia_app. set_config(..., true) is transaction-local and never leaks.
async function enterScope(
  tx: AporiaTx,
  setting: "app.learner_id" | "app.user_id",
  value: string,
): Promise<void> {
  await tx.execute(sql`SET LOCAL ROLE aporia_app`);
  await tx.execute(sql`SELECT set_config(${setting}, ${value}, true)`);
}

export function withLearnerScope<T>(
  db: AporiaDriverDb,
  learnerId: string,
  work: (tx: AporiaTx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await enterScope(tx, "app.learner_id", learnerId);
    return work(tx);
  });
}

// Sibling of withLearnerScope for the auth.* tables, which are scoped by account (app.user_id, ADR-037 section 8).
export function withUserScope<T>(
  db: AporiaDriverDb,
  userId: string,
  work: (tx: AporiaTx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await enterScope(tx, "app.user_id", userId);
    return work(tx);
  });
}
