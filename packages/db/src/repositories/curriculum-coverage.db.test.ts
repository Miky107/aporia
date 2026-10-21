import { randomUUID } from "node:crypto";
import type { CoverageMarkSummary } from "@aporia/graph";
import { and, eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { learnerConceptLinks } from "../schema/graph/concept-links";
import { learnerNodes } from "../schema/graph/nodes";
import { events } from "../schema/interaction/events";
import { threadCurriculumVersions } from "../schema/learner/thread_curriculum_versions";
import { recordOfType, startBoundSession } from "../testing/curriculum";
import { describeWithDatabase, type TestDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { newOrderedTestUlid, seedLearner, startThread } from "../testing/fixtures";
import { eraseThread } from "./adapters/drizzle/thread-erasure";

const HASH_A = "sha256:aaaa";
const HASH_B = "sha256:bbbb";
const HASH_C = "sha256:cccc";

// Appends one event of the given type to a session and returns its id.
async function record(
  db: TestDatabase,
  learnerId: string,
  sessionId: string,
  event: { readonly type: string; readonly payload: Record<string, unknown> },
): Promise<string> {
  const appended = await recordOfType(db.repos, learnerId, sessionId, event);
  if (appended === null) {
    throw new Error(`event of type ${event.type} was not appended`);
  }
  return appended.id;
}

// "concept:mark" pairs, sorted, so assertions do not depend on insertion order.
function marksOf(rows: readonly CoverageMarkSummary[]): string[] {
  return rows.map((row) => `${row.conceptKey}:${row.mark}`).sort();
}

describeWithDatabase("curriculum versions (PostgreSQL, ADR-036 decision 7)", (database) => {
  it("stores the first compile as version 1 and returns it again for the same input hash", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const input = { threadId: thread.id, inputHash: HASH_A, jobId: null, compiled: {} };
    const first = await repos.curriculum.insertVersion(learnerId, { ...input, draft: { n: 1 } });
    const again = await repos.curriculum.insertVersion(learnerId, { ...input, draft: { n: 2 } });
    expect(first.created).toBe(true);
    expect(first.version.version).toBe(1);
    expect(again.created).toBe(false);
    expect(again.version.id).toBe(first.version.id);
    expect(again.version.draft).toEqual({ n: 1 });
  });

  it("increments the version when the input changes and lists the newest first", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const input = { threadId: thread.id, jobId: null, compiled: {} };
    await repos.curriculum.insertVersion(learnerId, {
      ...input,
      inputHash: HASH_A,
      draft: { n: 1 },
    });
    const second = await repos.curriculum.insertVersion(learnerId, {
      ...input,
      inputHash: HASH_B,
      draft: { n: 2 },
    });
    expect(second.version.version).toBe(2);
    expect((await repos.curriculum.latest(learnerId, thread.id))?.version).toBe(2);
    const listed = await repos.curriculum.listVersions(learnerId, thread.id);
    expect(listed.map((summary) => summary.version)).toEqual([2, 1]);
    expect(listed[0]).not.toHaveProperty("draft");
    expect((await repos.curriculum.getVersion(learnerId, thread.id, 1))?.draft).toEqual({ n: 1 });
  });

  it("assigns distinct version numbers to concurrent compiles of one thread", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const inputs = [HASH_A, HASH_B, HASH_C].map((inputHash) => ({
      threadId: thread.id,
      inputHash,
      jobId: null,
      draft: {},
      compiled: {},
    }));
    const results = await Promise.all(
      inputs.map((input) => repos.curriculum.insertVersion(learnerId, input)),
    );
    expect(results.map((result) => result.version.version).sort()).toEqual([1, 2, 3]);
  });
});

describeWithDatabase(
  "curriculum version immutability and access (PostgreSQL, ADR-036 decision 7)",
  (database) => {
    it("rejects UPDATE on a stored version, even for the superuser", async () => {
      const { admin, repos } = database();
      const learnerId = await seedLearner(admin);
      const thread = await startThread(repos, learnerId);
      const { version } = await repos.curriculum.insertVersion(learnerId, {
        threadId: thread.id,
        inputHash: HASH_A,
        jobId: null,
        draft: {},
        compiled: {},
      });
      await expectDbError(
        admin.db
          .update(threadCurriculumVersions)
          .set({ inputHash: "sha256:tampered" })
          .where(eq(threadCurriculumVersions.id, version.id)),
        /is immutable/,
      );
    });

    it("hides one learner's versions from another learner", async () => {
      const { admin, repos } = database();
      const owner = await seedLearner(admin);
      const other = await seedLearner(admin);
      const thread = await startThread(repos, owner);
      await repos.curriculum.insertVersion(owner, {
        threadId: thread.id,
        inputHash: HASH_A,
        jobId: null,
        draft: {},
        compiled: {},
      });
      expect(await repos.curriculum.latest(other, thread.id)).toBeNull();
      expect(await repos.curriculum.listVersions(other, thread.id)).toEqual([]);
    });
  },
);

describeWithDatabase("coverage ledger (PostgreSQL, ADR-036 decision 6, SPEC-07)", (database) => {
  it("writes one mark per concept an event names and reads them per thread", async () => {
    const db = database();
    const learnerId = await seedLearner(db.admin);
    const { sessionId, threadId } = await startBoundSession(db.repos, learnerId, null);
    await record(db, learnerId, sessionId, {
      type: "moment.created",
      payload: { title: "Curva", conceptKeys: ["derivada", "limite", "Bad Key"] },
    });
    await record(db, learnerId, sessionId, {
      type: "evidence.recorded",
      payload: { conceptKeys: ["derivada"], outcome: "partial" },
    });
    await record(db, learnerId, sessionId, {
      type: "interpretation.made",
      payload: { title: "porque", intent: "justification", conceptKeys: ["limite"] },
    });
    const rows = await db.repos.coverage.listForThread(learnerId, threadId);
    expect(marksOf(rows)).toEqual([
      "derivada:practiced",
      "derivada:review",
      "derivada:seen",
      "limite:explained",
      "limite:seen",
    ]);
  });

  it("produces no duplicate marks when the same event is appended again", async () => {
    const db = database();
    const learnerId = await seedLearner(db.admin);
    const { sessionId, threadId } = await startBoundSession(db.repos, learnerId, null);
    const input = {
      id: newOrderedTestUlid(),
      sessionId,
      type: "moment.created",
      payload: { title: "Curva", conceptKeys: ["derivada"] },
      causationId: null,
    };
    const first = await db.repos.events.append(learnerId, input);
    const replay = await db.repos.events.append(learnerId, input);
    expect(first).not.toBeNull();
    expect(replay).toBeNull();
    expect(marksOf(await db.repos.coverage.listForThread(learnerId, threadId))).toEqual([
      "derivada:seen",
    ]);
  });

  it("hides one learner's marks from another learner", async () => {
    const db = database();
    const owner = await seedLearner(db.admin);
    const other = await seedLearner(db.admin);
    const { sessionId, threadId } = await startBoundSession(db.repos, owner, null);
    await record(db, owner, sessionId, {
      type: "moment.created",
      payload: { title: "Curva", conceptKeys: ["derivada"] },
    });
    expect(await db.repos.coverage.listForThread(owner, threadId)).toHaveLength(1);
    expect(await db.repos.coverage.listForThread(other, threadId)).toEqual([]);
  });
});

// Two threads of one learner: the first carries marks, a curriculum version and a prerequisite link;
// the second carries one mark and an analogy link that must survive the first thread's erasure.
async function seedErasureScenario(db: TestDatabase) {
  const learnerId = await seedLearner(db.admin);
  const first = await startBoundSession(db.repos, learnerId, null);
  const second = await startBoundSession(db.repos, learnerId, null);
  const momentId = await record(db, learnerId, first.sessionId, {
    type: "moment.created",
    payload: { title: "Curva", conceptKeys: ["derivada", "limite"] },
  });
  await record(db, learnerId, first.sessionId, {
    type: "evidence.recorded",
    payload: { conceptKeys: ["derivada"], outcome: "partial" },
  });
  const otherMomentId = await record(db, learnerId, second.sessionId, {
    type: "moment.created",
    payload: { title: "Otra", conceptKeys: ["derivada"] },
  });
  await db.repos.curriculum.insertVersion(learnerId, {
    threadId: first.threadId,
    inputHash: HASH_A,
    jobId: null,
    draft: {},
    compiled: {},
  });
  await seedConceptGraph(db, learnerId, momentId, otherMomentId);
  return { learnerId, first: first.threadId, second: second.threadId };
}

// The scenario's concepts: a prerequisite link from the first moment and an analogy link from the second.
async function seedConceptGraph(
  db: TestDatabase,
  learnerId: string,
  momentId: string,
  otherMomentId: string,
): Promise<void> {
  const derivada = randomUUID();
  const limite = randomUUID();
  await db.admin.db.insert(learnerNodes).values([
    {
      id: derivada,
      learnerId,
      kind: "concept",
      title: "derivada",
      origin: "system",
      canonicalKey: "derivada",
      sourceEventId: momentId,
    },
    {
      id: limite,
      learnerId,
      kind: "concept",
      title: "limite",
      origin: "system",
      canonicalKey: "limite",
      sourceEventId: momentId,
    },
  ]);
  const [low, high] = derivada < limite ? [derivada, limite] : [limite, derivada];
  await db.admin.db.insert(learnerConceptLinks).values([
    {
      id: randomUUID(),
      learnerId,
      nodeAId: low,
      nodeBId: high,
      relation: "prerequisite",
      status: "suggested",
      origin: "system",
      score: 0.9,
      suggestedEventId: momentId,
    },
    {
      id: randomUUID(),
      learnerId,
      nodeAId: low,
      nodeBId: high,
      relation: "analogy",
      mapping: "paralelo",
      status: "suggested",
      origin: "system",
      score: 0.85,
      suggestedEventId: otherMomentId,
    },
  ]);
}

describeWithDatabase("thread erasure of derived rows (PostgreSQL, ADR-036)", (database) => {
  it("removes one thread's marks, versions and links, and keeps the other thread and the events", async () => {
    const db = database();
    const { learnerId, first, second } = await seedErasureScenario(db);
    const counts = await eraseThread(db.app.db, learnerId, first);
    expect(counts).toEqual({ coverageMarks: 4, curriculumVersions: 1, conceptLinks: 1 });
    expect(await db.repos.coverage.listForThread(learnerId, first)).toEqual([]);
    expect(await db.repos.curriculum.latest(learnerId, first)).toBeNull();
    expect(marksOf(await db.repos.coverage.listForThread(learnerId, second))).toEqual([
      "derivada:seen",
    ]);
    const remainingLinks = await db.admin.db
      .select()
      .from(learnerConceptLinks)
      .where(eq(learnerConceptLinks.learnerId, learnerId));
    expect(remainingLinks.map((link) => link.relation)).toEqual(["analogy"]);
    const concepts = await db.admin.db
      .select()
      .from(learnerNodes)
      .where(and(eq(learnerNodes.learnerId, learnerId), eq(learnerNodes.kind, "concept")));
    expect(concepts).toHaveLength(2);
    expect(await db.admin.db.select().from(events).where(eq(events.threadId, first))).toHaveLength(
      2,
    );
  });

  it("returns zero counts when a second erasure finds nothing left", async () => {
    const db = database();
    const { learnerId, first } = await seedErasureScenario(db);
    await eraseThread(db.app.db, learnerId, first);
    expect(await eraseThread(db.app.db, learnerId, first)).toEqual({
      coverageMarks: 0,
      curriculumVersions: 0,
      conceptLinks: 0,
    });
  });

  it("does not erase another learner's rows for the same thread id", async () => {
    const db = database();
    const { learnerId, first } = await seedErasureScenario(db);
    const intruder = await seedLearner(db.admin);
    expect(await eraseThread(db.app.db, intruder, first)).toEqual({
      coverageMarks: 0,
      curriculumVersions: 0,
      conceptLinks: 0,
    });
    expect(marksOf(await db.repos.coverage.listForThread(learnerId, first))).toHaveLength(4);
  });
});
