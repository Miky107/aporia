import { orderedPair } from "@aporia/graph";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { noopCipher } from "../../crypto/index";
import { withLearnerScope } from "../../repositories/_shared/scope";
import { learnerConceptLinks } from "../../schema/graph/concept-links";
import { describeWithDatabase, type TestDatabase } from "../../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../../testing/fixtures";
import { nodeId } from "../ids";
import type { AddLink, AddNode, DecideLink, Delta } from "../types";
import { applyDeltas } from "./delta-sink";

const AT = new Date("2026-01-01T00:00:00Z");

function conceptNode(
  learnerId: string,
  threadId: string,
  sourceEventId: string,
  ordinal: number,
): AddNode {
  return {
    op: "AddNode",
    id: nodeId(sourceEventId, ordinal),
    learnerId,
    threadId,
    nodeKind: "concept",
    title: `Concept ${String(ordinal)}`,
    body: {},
    origin: "test",
    confidence: null,
    sourceEventId,
    aiInvocationId: null,
    tValid: AT,
  };
}

function suggestion(
  learnerId: string,
  sourceEventId: string,
  [first, second]: readonly [string, string],
): AddLink {
  const { nodeA, nodeB } = orderedPair("same_concept", first, second);
  return {
    op: "AddLink",
    id: nodeId(sourceEventId, 2),
    learnerId,
    relation: "same_concept",
    nodeAId: nodeA,
    nodeBId: nodeB,
    mapping: null,
    score: 0.9,
    origin: "system",
    suggestedEventId: sourceEventId,
    recordedAt: AT,
  };
}

function decision(
  learnerId: string,
  linkId: string,
  eventId: string,
  status: DecideLink["status"],
): DecideLink {
  return { op: "DecideLink", learnerId, linkId, status, eventId, at: AT };
}

function applyAll(
  database: TestDatabase,
  learnerId: string,
  deltas: readonly Delta[],
): Promise<void> {
  return withLearnerScope(database.app.db, learnerId, (tx) => applyDeltas(tx, noopCipher, deltas));
}

function linksOf(database: TestDatabase, learnerId: string) {
  return withLearnerScope(database.app.db, learnerId, (tx) =>
    tx.select().from(learnerConceptLinks).where(eq(learnerConceptLinks.learnerId, learnerId)),
  );
}

async function suggestedThenDecided(database: TestDatabase): Promise<void> {
  const learnerId = await seedLearner(database.admin);
  const thread = await startThread(database.repos, learnerId);
  const session = await startSession(database.repos, learnerId, thread.id);
  const sourceEventId = await recordEvent(database.repos, learnerId, session.id);
  const decidedEventId = await recordEvent(database.repos, learnerId, session.id);
  const first = conceptNode(learnerId, thread.id, sourceEventId, 0);
  const second = conceptNode(learnerId, thread.id, sourceEventId, 1);
  const link = suggestion(learnerId, sourceEventId, [first.id, second.id]);

  await applyAll(database, learnerId, [first, second, link]);
  await applyAll(database, learnerId, [link]);
  await applyAll(database, learnerId, [decision(learnerId, link.id, decidedEventId, "confirmed")]);
  await applyAll(database, learnerId, [decision(learnerId, link.id, decidedEventId, "rejected")]);

  const rows = await linksOf(database, learnerId);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    id: link.id,
    status: "confirmed",
    decidedEventId,
    origin: "system",
  });
}

describeWithDatabase("concept link projection store (PostgreSQL)", (db) => {
  it("keeps one suggested row across a replay and lets only the first decision stand", () =>
    suggestedThenDecided(db()));
});
