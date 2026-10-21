import { and, eq, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { erasures } from "../../../schema/security/privacy";
import type { AporiaTx } from "../../_shared/scope";
import type {
  AccountErasureInput,
  AccountErasureOutcome,
  AuthErasureReport,
} from "../../ports/erasure-repository";
import { eraseAuthRows } from "./auth-erasure-rows";
import {
  afterGraphNodeSteps,
  eraseAppendOnly,
  graphNodeSteps,
  runBeforeAppendOnly,
  sessionSteps,
} from "./account-erasure-learner";
import {
  assertNoAppendOnlyRows,
  dataExportBlobKeys,
  eraseProjectAppendOnly,
  knowledgeSteps,
  projectChildSteps,
  userOwnedSteps,
} from "./account-erasure-owned";
import { runSteps } from "./account-erasure-steps";
import { findLearnerId } from "./learner-lookup";

interface PurgeResult {
  readonly deleted: Record<string, number>;
  readonly blobKeys: string[];
  readonly learnerId: string | null;
}

async function setScope(
  tx: AporiaTx,
  setting: "app.user_id" | "app.learner_id",
  value: string,
): Promise<void> {
  await tx.execute(sql`SELECT set_config(${setting}, ${value}, true)`);
}

// Locks the audit row against a concurrent cancel. Returns false when it is not pending (cancelled, completed, not
// found, or another account's), in which case the purge does nothing.
async function lockPendingErasure(tx: AporiaTx, input: AccountErasureInput): Promise<boolean> {
  const rows = await tx
    .select({ id: erasures.id })
    .from(erasures)
    .where(
      and(
        eq(erasures.id, input.erasureId),
        eq(erasures.userId, input.userId),
        eq(erasures.scope, "account"),
        eq(erasures.status, "pending"),
      ),
    )
    .for("update");
  return rows.length === 1;
}

// Learner-keyed rows, in the order the foreign keys require. Runs with app.learner_id set to this learner.
async function purgeLearner(
  tx: AporiaTx,
  learnerId: string,
  deleted: Record<string, number>,
): Promise<void> {
  await setScope(tx, "app.learner_id", learnerId);
  await runBeforeAppendOnly(tx, learnerId, deleted);
  await eraseAppendOnly(tx, learnerId, deleted);
  await runSteps(tx, sessionSteps(learnerId), deleted);
}

async function markCompleted(
  tx: AporiaTx,
  input: AccountErasureInput,
  deleted: Record<string, number>,
): Promise<void> {
  // The audit row keeps counts and a hash only: user and target identifiers are cleared (ADR-025).
  await tx
    .update(erasures)
    .set({
      userId: null,
      targetId: null,
      status: "completed",
      scopeHash: input.scopeHash,
      completedAt: input.now,
      report: deleted,
    })
    .where(eq(erasures.id, input.erasureId));
}

// The account purge. One transaction carries both app.user_id and app.learner_id, so user-keyed and learner-keyed
// policies both see the account. Any throw rolls the whole thing back.
async function runAccountPurge(
  tx: AporiaTx,
  input: AccountErasureInput,
): Promise<PurgeResult | null> {
  const { userId } = input;
  await setScope(tx, "app.user_id", userId);
  if (!(await lockPendingErasure(tx, input))) {
    return null;
  }
  await assertNoAppendOnlyRows(tx, userId);
  const blobKeys = await dataExportBlobKeys(tx, userId);
  const learnerId = await findLearnerId(tx, userId);
  const deleted: Record<string, number> = {};
  if (learnerId !== null) {
    await purgeLearner(tx, learnerId, deleted);
  }
  // Append-only project rows go first: they reference artifacts and experiments, which projectChildSteps deletes.
  await eraseProjectAppendOnly(tx, userId, deleted);
  await runSteps(tx, projectChildSteps(userId), deleted);
  if (learnerId !== null) {
    await runSteps(tx, graphNodeSteps(learnerId), deleted);
    await runSteps(tx, afterGraphNodeSteps(learnerId), deleted);
  }
  await runSteps(tx, knowledgeSteps(userId), deleted);
  await runSteps(tx, userOwnedSteps(userId), deleted);
  const auth: AuthErasureReport = await eraseAuthRows(tx, userId);
  for (const key of Object.keys(auth) as (keyof AuthErasureReport)[]) {
    deleted[`auth.${key}`] = auth[key];
  }
  await markCompleted(tx, input, deleted);
  return { deleted, blobKeys, learnerId };
}

// Erases one account. The learner's key is shredded after commit, as in eraseLearner: a failure after commit leaves
// key material behind but no rows, and the job's rerun is a no-op because the audit row is already completed.
export async function eraseAccountRows(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  input: AccountErasureInput,
): Promise<AccountErasureOutcome> {
  const result = await db.transaction((tx) => runAccountPurge(tx, input));
  if (result === null) {
    return { status: "skipped" };
  }
  if (result.learnerId !== null) {
    await cipher.shred(result.learnerId);
  }
  return {
    status: "completed",
    deleted: result.deleted,
    blobKeys: result.blobKeys,
    shredded: result.learnerId !== null,
  };
}
