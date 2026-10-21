import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import type { AporiaClient } from "../client";
import { learnerConceptLinks } from "../schema/graph/concept-links";
import { learnerNodes } from "../schema/graph/nodes";
import { describeWithDatabase } from "../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../testing/fixtures";
import type { Repositories } from "./ports/repositories";

// A learner's turn event: the source of the concept nodes and the link below.
async function seedSourceEvent(repos: Repositories, learnerId: string): Promise<string> {
  const thread = await startThread(repos, learnerId);
  const session = await startSession(repos, learnerId, thread.id);
  return recordEvent(repos, learnerId, session.id);
}

// Two concepts and one suggested link between them, owned by one learner.
async function seedLinkedConcepts(
  admin: AporiaClient,
  learnerId: string,
  sourceEventId: string,
): Promise<void> {
  const nodeA = randomUUID();
  const nodeB = randomUUID();
  await admin.db.insert(learnerNodes).values([
    {
      id: nodeA,
      learnerId,
      kind: "concept",
      title: "derivada",
      origin: "system",
      canonicalKey: `derivada-${nodeA}`,
      sourceEventId,
    },
    {
      id: nodeB,
      learnerId,
      kind: "concept",
      title: "limite",
      origin: "system",
      canonicalKey: `limite-${nodeB}`,
      sourceEventId,
    },
  ]);
  const [first, second] = nodeA < nodeB ? [nodeA, nodeB] : [nodeB, nodeA];
  await admin.db.insert(learnerConceptLinks).values({
    id: randomUUID(),
    learnerId,
    nodeAId: first,
    nodeBId: second,
    relation: "prerequisite",
    mapping: null,
    status: "suggested",
    score: 0.9,
    origin: "system",
    suggestedEventId: sourceEventId,
  });
}

describeWithDatabase("concept link erasure (PostgreSQL, ADR-036)", (database) => {
  it("erases the links and concept nodes of the erased learner and keeps another learner's", async () => {
    const { admin, repos } = database();
    const learner = await seedLearner(admin);
    const other = await seedLearner(admin);
    await seedLinkedConcepts(admin, learner, await seedSourceEvent(repos, learner));
    await seedLinkedConcepts(admin, other, await seedSourceEvent(repos, other));

    await repos.erasure.eraseLearner(learner);

    expect(
      await admin.db
        .select()
        .from(learnerConceptLinks)
        .where(eq(learnerConceptLinks.learnerId, learner)),
    ).toEqual([]);
    expect(
      await admin.db.select().from(learnerNodes).where(eq(learnerNodes.learnerId, learner)),
    ).toEqual([]);
    expect(
      await admin.db
        .select()
        .from(learnerConceptLinks)
        .where(eq(learnerConceptLinks.learnerId, other)),
    ).toHaveLength(1);
    expect(
      await admin.db.select().from(learnerNodes).where(eq(learnerNodes.learnerId, other)),
    ).toHaveLength(2);
  });
});
