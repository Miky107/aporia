import { type EdgeKind, type NodeKind, PlannerExcerptSchema, ProgressionSchema } from "@aporia/core/generated";
import { validateEdge } from "@aporia/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createMemoryGraph } from "../adapters/memory/index.js";
import { createProgressionQuery } from "../excerpt/query.js";
import { PLANNER_BOUNDS } from "../kinds.js";
import { rankCandidates } from "../progression/rank.js";
import { toProgression } from "../progression/derive.js";
import { uuidv5 } from "../ids.js";
import { CONTRACT, chainCurriculum, event, evidenceEvent, kn, LEARNER, T0, THREAD } from "../testing/fixtures.js";

const [A, B, C, D] = ["A", "B", "C", "D"].map(kn) as [string, string, string, string];
const MISC = uuidv5("misc:1");
const graph = () => createMemoryGraph({
  curriculum: chainCurriculum(),
  contractOf: () => CONTRACT,
  moments: [{ threadId: THREAD, momentId: uuidv5("m1"), figNumber: 1, title: "Momento", createdAt: T0 }],
});
const days = (n: number): Date => new Date(T0.getTime() + n * 86_400_000);

describe("evidence projection", () => {
  it("writes evidence, mastery and frontier, and unlocks dependents", async () => {
    const g = graph();
    const first = await g.runner.project(evidenceEvent([A], "consistent"));
    await g.runner.project(evidenceEvent([A], "consistent", { kind: "explain" }));
    expect(first.map((d) => d.op)).toContain("UpsertMastery");
    expect(g.state.mastery.has(`${LEARNER}|${A}`)).toBe(true);
    const frontierKns = [...g.state.frontier.values()].map((f) => f.knId);
    expect(frontierKns).toContain(B);
    expect(frontierKns).not.toContain(C);
    expect(g.state.cursors.get(LEARNER)).toBeDefined();
  });

  it("is idempotent on replay of the same event", async () => {
    const g = graph();
    const e = evidenceEvent([A], "consistent");
    await g.runner.project(e);
    const snapshot = [g.state.nodes.size, g.state.edges.size, g.state.evidence.size];
    await g.runner.project(e);
    expect([g.state.nodes.size, g.state.edges.size, g.state.evidence.size]).toEqual(snapshot);
  });

  it("property: every emitted edge connects kinds the contract accepts", async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.constantFrom("consistent", "partial", "tension", "inconclusive"), { minLength: 1, maxLength: 6 }), async (outcomes) => {
      const g = graph();
      for (const outcome of outcomes) {
        await g.runner.project(evidenceEvent([A, B], outcome));
      }
      await g.runner.project(event("misconception.detected", { misconceptionId: MISC, conceptId: A, confidence: 0.9 }));
      for (const edge of g.state.edges.values()) {
        const from = g.state.nodes.get(`${LEARNER}|${edge.fromId}`);
        expect(from).toBeDefined();
        const to = edge.edgeKind === "holds" ? "misconception" : "concept";
        const candidate = { kind: edge.edgeKind as EdgeKind, fromId: edge.fromId, toKnId: edge.toKnId };
        expect(validateEdge(candidate, { from: from?.nodeKind as NodeKind, to })).toEqual([]);
      }
    }), { numRuns: 20 });
  });

  it("ignores unknown event types but advances the cursor", async () => {
    const g = graph();
    expect(await g.runner.project(event("session.started", {}))).toEqual([]);
    expect(g.state.cursors.size).toBe(1);
  });

  it("skips evidence without concepts", async () => {
    expect(await graph().runner.project(evidenceEvent([], "consistent"))).toEqual([]);
  });
});

describe("misconception lifecycle", () => {
  const detect = (confidence: number) => event("misconception.detected", { misconceptionId: MISC, conceptId: A, confidence, title: "Thinks X" });

  it("opens a hold above the threshold only once and not below it", async () => {
    const g = graph();
    expect(await g.runner.project(detect(0.3))).toEqual([]);
    expect((await g.runner.project(detect(0.8))).map((d) => d.op)).toEqual(["AddNode", "AddEdge", "AddEdge"]);
    expect(await g.runner.project(detect(0.9))).toEqual([]);
    expect(await g.reader.openMisconceptions(LEARNER, 3)).toHaveLength(1);
  });

  it("repairs after consistent evidence on two distinct representations", async () => {
    const g = graph();
    await g.runner.project(detect(0.8));
    await g.runner.project(evidenceEvent([A], "consistent", { representation: "graph" }, days(1)));
    expect(await g.reader.openMisconceptions(LEARNER, 3)).toHaveLength(1);
    const deltas = await g.runner.project(evidenceEvent([A], "consistent", { representation: "table" }, days(2)));
    expect(deltas.some((d) => d.op === "Invalidate")).toBe(true);
    expect(await g.reader.openMisconceptions(LEARNER, 3)).toHaveLength(0);
  });
});

describe("excerpt and progressions", () => {
  it("builds a schema-valid, bounded excerpt of at most 6 reader calls", async () => {
    const g = graph();
    await g.runner.project(evidenceEvent([A], "consistent"));
    await g.runner.project(evidenceEvent([A], "consistent", { kind: "explain" }));
    await g.runner.project(event("misconception.detected", { misconceptionId: MISC, conceptId: A, confidence: 0.9 }));
    let calls = 0;
    const counted = Object.fromEntries(Object.entries(g.reader).map(([name, fn]) => [name, (...args: unknown[]) => { calls += 1; return (fn as (...a: unknown[]) => unknown)(...args); }])) as unknown as typeof g.reader;
    const excerpt = await createProgressionQuery(counted).excerpt({ learnerId: LEARNER, threadId: THREAD, contractId: CONTRACT, now: days(1), stuckOn: C });
    expect(PlannerExcerptSchema.safeParse(excerpt).success).toBe(true);
    expect(calls).toBeLessThanOrEqual(6);
    expect(excerpt.frontier.length).toBeLessThanOrEqual(PLANNER_BOUNDS.frontier);
    expect(excerpt.openMisconceptions).toHaveLength(1);
    expect(excerpt.stuck?.knId).toBe(C);
    expect(excerpt.recentMoments).toHaveLength(1);
    expect(excerpt.prereqChain.length).toBeGreaterThan(0);
  });

  it("golden: empty learner yields a valid empty excerpt with null stuck", async () => {
    const excerpt = await createProgressionQuery(graph().reader).excerpt({ learnerId: LEARNER, threadId: THREAD, contractId: null, now: T0 });
    expect(PlannerExcerptSchema.parse(excerpt)).toMatchObject({ frontier: [], due: [], openMisconceptions: [], recentEvidence: [], prereqChain: [], stuck: null });
  });

  it("surfaces due concepts and validates progressions against the contract", async () => {
    const g = graph();
    for (const kind of ["solve", "explain", "transfer", "solve"]) {
      await g.runner.project(evidenceEvent([A], "consistent", { kind }));
    }
    const query = createProgressionQuery(g.reader);
    const excerpt = await query.excerpt({ learnerId: LEARNER, threadId: THREAD, contractId: CONTRACT, now: days(400) });
    expect(excerpt.due.map((d) => d.knId)).toContain(A);
    const progressions = await query.progressions(LEARNER, [A, D]);
    expect(progressions).toHaveLength(1);
    progressions.forEach((p) => { expect(ProgressionSchema.safeParse(p).success).toBe(true); });
  });

  it("ranks the frontier deterministically and by readiness", async () => {
    const g = graph();
    await g.runner.project(evidenceEvent([A], "consistent"));
    const query = createProgressionQuery(g.reader);
    const first = await query.rankedFrontier(LEARNER, CONTRACT, days(1), 3);
    expect(await query.rankedFrontier(LEARNER, CONTRACT, days(1), 3)).toEqual(first);
    expect(first.length).toBeGreaterThan(0);
    const ranks = first.map((r) => r.rank);
    expect([...ranks].sort((a, b) => b - a)).toEqual(ranks);
  });

  it("property: ranking is order-independent and bounded by k", async () => {
    const g = graph();
    await g.runner.project(evidenceEvent([A], "consistent"));
    const rowsAll = await g.reader.frontier(LEARNER, CONTRACT, 20);
    fc.assert(fc.property(fc.shuffledSubarray([...rowsAll]), fc.integer({ min: 0, max: 5 }), (subset, k) => {
      const ranked = rankCandidates(subset, T0, k);
      expect(ranked.length).toBeLessThanOrEqual(k);
      expect(rankCandidates([...subset].reverse(), T0, k)).toEqual(ranked);
    }));
  });

  it("toProgression keeps only contract evidence kinds", () => {
    const row = { ...(g0().state.mastery.values().next().value ?? emptyRow()) };
    expect(ProgressionSchema.safeParse(toProgression(row)).success).toBe(true);
  });
});

function g0() { return graph(); }
function emptyRow() {
  return { knId: A, alpha: 3, beta: 2, state: "practiced" as const, counts: { solve: 2, bogus: 4 }, lastTransferAt: null, lastReviewAt: null, nextReviewAt: T0, intervalDays: 3, helpProfile: null };
}
