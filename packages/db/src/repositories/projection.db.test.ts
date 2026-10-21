import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { learnerConceptLinks } from "../schema/graph/concept-links";
import { learnerNodes } from "../schema/graph/nodes";
import { assessmentEvidence } from "../schema/learner/assessment_evidence";
import {
  recordEvidence,
  recordOfType,
  seedCurriculum,
  startBoundSession,
} from "../testing/curriculum";
import { describeWithDatabase } from "../testing/describe-with-database";
import { newTestUlid, recordEvent, seedLearner } from "../testing/fixtures";

describeWithDatabase("evidence projection (PostgreSQL)", (database) => {
  it("updates mastery, review queue, frontier and the ledger inside the append transaction", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { kns, contractId } = await seedCurriculum(admin, learnerId, 3, [
      [1, 0],
      [2, 1],
    ]);
    const [root, middle, leaf] = kns as [string, string, string];
    const { sessionId } = await startBoundSession(repos, learnerId, contractId);

    await recordEvidence(repos, learnerId, { sessionId, knId: root, kind: "solve" });

    const mastery = await repos.mastery.get(learnerId, root);
    expect(mastery).toMatchObject({ state: "practiced", alpha: 2, beta: 1 });
    expect(mastery?.nextReviewAt).not.toBeNull();
    const frontier = (await repos.mastery.frontier(learnerId, contractId, 10)).map(
      (entry) => entry.knId,
    );
    expect(frontier).toContain(middle);
    expect(frontier).not.toContain(leaf);
    const later = new Date(Date.now() + 400 * 86_400_000);
    expect((await repos.mastery.reviewQueue(learnerId, later, 10)).map((row) => row.knId)).toEqual([
      root,
    ]);
    expect(await repos.mastery.reviewQueue(learnerId, new Date(), 10)).toEqual([]);
    const ledger = await admin.db
      .select()
      .from(assessmentEvidence)
      .where(eq(assessmentEvidence.learnerId, learnerId));
    expect(ledger.map((row) => row.knIds)).toEqual([[root]]);
  });

  it("is idempotent for a repeated event id and keeps the cursor on the last event", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { kns, contractId } = await seedCurriculum(admin, learnerId, 1, []);
    const { sessionId } = await startBoundSession(repos, learnerId, contractId);
    const input = {
      id: newTestUlid(),
      sessionId,
      type: "evidence.recorded",
      payload: { knIds: kns, kind: "solve", outcome: "consistent" },
      causationId: null,
    };
    expect(await repos.events.append(learnerId, input)).not.toBeNull();
    expect(await repos.events.append(learnerId, input)).toBeNull();
    expect((await repos.mastery.get(learnerId, kns[0] ?? ""))?.alpha).toBe(2);
    expect((await repos.projection.cursor(learnerId))?.lastEventId).toBe(input.id);
  });
});

describeWithDatabase("projection rebuild (PostgreSQL)", (database) => {
  it("replays the event log into identical derived rows, twice", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { kns, contractId } = await seedCurriculum(admin, learnerId, 2, [[1, 0]]);
    const root = kns[0] ?? "";
    const { sessionId } = await startBoundSession(repos, learnerId, contractId);
    await recordEvidence(repos, learnerId, { sessionId, knId: root, kind: "solve" });
    await recordEvidence(repos, learnerId, {
      sessionId,
      knId: root,
      kind: "justify",
      outcome: "partial",
    });
    await recordOfType(repos, learnerId, sessionId, {
      type: "interpretation.made",
      payload: { title: "idea", knId: root },
    });
    const snapshot = async () => ({
      mastery: (await repos.mastery.listByKns(learnerId, kns)).map((row) => ({
        ...row,
        updatedAt: null,
      })),
      nodes: (await repos.graph.listNodes(learnerId, {})).items.map((node) => node.id),
      frontier: await repos.mastery.frontier(learnerId, contractId, 10),
    });
    const before = await snapshot();

    expect(await repos.projection.rebuild(learnerId)).toBe(3);
    expect(await repos.projection.rebuild(learnerId)).toBe(3);

    expect(await snapshot()).toEqual(before);
    expect(await repos.projection.isStale(learnerId)).toBe(false);
  });
});

describeWithDatabase("projection rebuild concept links (PostgreSQL)", (database) => {
  it("clears the learner's concept links, since the event log holds no link rows to replay", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { contractId } = await seedCurriculum(admin, learnerId, 1, []);
    const { sessionId } = await startBoundSession(repos, learnerId, contractId);
    const sourceEventId = await recordEvent(repos, learnerId, sessionId);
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
    const linksOf = () =>
      admin.db
        .select()
        .from(learnerConceptLinks)
        .where(eq(learnerConceptLinks.learnerId, learnerId));
    expect(await linksOf()).toHaveLength(1);

    await repos.projection.rebuild(learnerId);

    expect(await linksOf()).toEqual([]);
  });
});
