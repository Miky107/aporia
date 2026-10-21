import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { knowledgeNodes } from "../schema/knowledge/knowledge_nodes";
import { assessmentEvidence } from "../schema/learner/assessment_evidence";
import { describeWithDatabase } from "../testing/describe-with-database";
import { newOrderedTestUlid, seedLearner, startSession, startThread } from "../testing/fixtures";
import type { Repositories } from "./ports/repositories";

// The payload a challenge attempt records (apps/api challenges/attempt.ts), with its concept resolved to a node.
async function challengeEvidence(
  repos: Repositories,
  learnerId: string,
  input: {
    readonly sessionId: string;
    readonly knId: string;
    readonly kind: string;
    readonly outcome: string;
    readonly helpLevel: number;
  },
): Promise<void> {
  await repos.events.append(learnerId, {
    id: newOrderedTestUlid(),
    sessionId: input.sessionId,
    type: "evidence.recorded",
    payload: {
      knIds: [input.knId],
      conceptKeys: ["derivada"],
      kind: input.kind,
      outcome: input.outcome,
      weight: 1,
      confidence: 0.9,
      helpLevel: input.helpLevel,
      itemHash: "hash",
      verifier: "rubric",
    },
    causationId: null,
  });
}

describeWithDatabase("concept mastery (PostgreSQL)", (database) => {
  it("maps a concept key to one learner-owned knowledge node, however often it is ensured", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const first = await repos.mastery.ensureConcept(learnerId, "derivada", "derivada");
    expect(await repos.mastery.ensureConcept(learnerId, "derivada", "Derivada")).toBe(first);
    expect(
      await repos.mastery.ensureConcept(await seedLearner(admin), "derivada", "derivada"),
    ).not.toBe(first);
    const nodes = await admin.db.select().from(knowledgeNodes).where(eq(knowledgeNodes.id, first));
    expect(nodes).toMatchObject([{ type: "concept", title: "derivada", createdBy: learnerId }]);
  });

  it("feeds challenge evidence into mastery, the evidence ledger and transfer_ratio", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { id: threadId } = await startThread(repos, learnerId);
    const { id: sessionId } = await startSession(repos, learnerId, threadId);
    const knId = await repos.mastery.ensureConcept(learnerId, "derivada", "derivada");

    await challengeEvidence(repos, learnerId, {
      sessionId,
      knId,
      kind: "solve",
      outcome: "consistent",
      helpLevel: 0,
    });
    await challengeEvidence(repos, learnerId, {
      sessionId,
      knId,
      kind: "transfer",
      outcome: "partial",
      helpLevel: 1,
    });

    const mastery = await repos.mastery.get(learnerId, knId);
    expect(mastery?.state).not.toBe("not_introduced");
    expect(mastery?.alpha).toBeGreaterThan(1);
    const ledger = await admin.db
      .select()
      .from(assessmentEvidence)
      .where(eq(assessmentEvidence.learnerId, learnerId));
    expect(ledger.map((row) => [row.knIds, row.kind, row.helpLevel])).toEqual(
      expect.arrayContaining([
        [[knId], "solve", 0],
        [[knId], "transfer", 1],
      ]),
    );
    const metrics = await repos.mastery.learningMetrics(learnerId);
    expect(metrics.transferRatio).toEqual({ value: 0.5, concepts: 1 });
    expect(metrics.retention7d).toEqual({ value: null, concepts: 0 });
  });
});
