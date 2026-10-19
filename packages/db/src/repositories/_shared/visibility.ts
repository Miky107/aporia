import { and, eq } from "drizzle-orm";
import { sessions } from "../../schema/interaction/sessions";
import { threads } from "../../schema/interaction/threads";
import { requireRow } from "./rows";
import type { AporiaTx } from "./scope";

// Fails with EntityNotFoundError when RLS hides the thread from the current learner.
export async function requireVisibleThread(tx: AporiaTx, threadId: string): Promise<void> {
  const rows = await tx
    .select({ id: threads.id })
    .from(threads)
    .where(eq(threads.id, threadId))
    .limit(1);
  requireRow(rows, "thread");
}

// Locks the thread row for the rest of the transaction (serializes fig_number assignment).
export async function lockVisibleThread(tx: AporiaTx, threadId: string): Promise<void> {
  const rows = await tx
    .select({ id: threads.id })
    .from(threads)
    .where(eq(threads.id, threadId))
    .for("update");
  requireRow(rows, "thread");
}

export async function requireSessionInThread(
  tx: AporiaTx,
  sessionId: string,
  threadId: string,
): Promise<void> {
  const rows = await tx
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.threadId, threadId)))
    .limit(1);
  requireRow(rows, "session in thread");
}
