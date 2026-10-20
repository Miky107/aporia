import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { noopCipher } from "../../crypto/index";
import { withLearnerScope } from "../../repositories/_shared/scope";
import { learnerNodes } from "../../schema/graph/nodes";
import { describeWithDatabase, type TestDatabase } from "../../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../../testing/fixtures";
import { nodeId } from "../ids";
import type { AddNode } from "../types";
import { applyDeltas } from "./delta-sink";

// Above one INSERT batch (500) and not a multiple of it, so the last batch is partial.
const NODE_COUNT = 1201;

async function insertsEveryNode(database: TestDatabase): Promise<void> {
  const learnerId = await seedLearner(database.admin);
  const thread = await startThread(database.repos, learnerId);
  const session = await startSession(database.repos, learnerId, thread.id);
  const sourceEventId = await recordEvent(database.repos, learnerId, session.id);
  const deltas: AddNode[] = Array.from({ length: NODE_COUNT }, (_, ordinal) => ({
    op: "AddNode",
    id: nodeId(sourceEventId, ordinal),
    learnerId,
    threadId: thread.id,
    nodeKind: "concept",
    title: `Node ${String(ordinal)}`,
    body: {},
    origin: "test",
    confidence: null,
    sourceEventId,
    aiInvocationId: null,
    tValid: new Date("2026-01-01T00:00:00Z"),
  }));

  const readBack = await withLearnerScope(database.app.db, learnerId, async (tx) => {
    await applyDeltas(tx, noopCipher, deltas);
    return tx.select({ id: learnerNodes.id }).from(learnerNodes).where(eq(learnerNodes.learnerId, learnerId));
  });

  expect(readBack).toHaveLength(NODE_COUNT);
  expect(new Set(readBack.map((row) => row.id))).toEqual(new Set(deltas.map((delta) => delta.id)));
}

describeWithDatabase("delta sink (PostgreSQL)", (db) => {
  it(`writes all ${String(NODE_COUNT)} nodes across batches and reads them all back`, () => insertsEveryNode(db()));
});
