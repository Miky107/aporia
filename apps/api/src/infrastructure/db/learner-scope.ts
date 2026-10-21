import {
  withLearnerScope as runLearnerScope,
  type AporiaDriverDb,
  type AporiaTx,
} from "@aporia/db";

export type LearnerTx = AporiaTx;

/** One transaction with `app.learner_id` set (transaction-local), so RLS policies see the learner. */
export function withLearnerScope<T>(
  db: AporiaDriverDb,
  learnerId: string,
  work: (tx: LearnerTx) => Promise<T>,
): Promise<T> {
  return runLearnerScope(db, learnerId, work);
}
