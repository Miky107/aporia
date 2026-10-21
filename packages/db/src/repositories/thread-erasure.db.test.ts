import { count, eq } from "drizzle-orm";
import { expect, it } from "vitest";
import type { AporiaClient } from "../client";
import { events } from "../schema/interaction/events";
import { moments } from "../schema/interaction/moments";
import { threads } from "../schema/interaction/threads";
import { learners } from "../schema/learner/learners";
import { graphNodes } from "../schema/project/graph_nodes";
import { projects } from "../schema/project/projects";
import { erasures } from "../schema/security/privacy";
import { type TestDatabase, describeWithDatabase } from "../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../testing/fixtures";
import { requireRow } from "./_shared/rows";

// ADR-025: a thread erasure runs the privileged purge for one thread under its pending tombstone. These tests run it as
// aporia_app with the scopes the job uses, and check that it removes that thread's events and moments and nothing else,
// and that the audit row keeps counts only.
const DAY_MS = 24 * 60 * 60 * 1000;

interface SeededThread {
  readonly threadId: string;
  readonly sessionId: string;
}

// One thread with two events and one moment in its session.
async function seedThread(database: TestDatabase, learnerId: string): Promise<SeededThread> {
  const { repos } = database;
  const thread = await startThread(repos, learnerId);
  const session = await startSession(repos, learnerId, thread.id);
  const turn = await recordEvent(repos, learnerId, session.id);
  await recordEvent(repos, learnerId, session.id);
  await repos.moments.append(learnerId, {
    threadId: thread.id,
    sessionId: session.id,
    parentMomentId: null,
    turnId: turn,
    title: "Moment",
    spec: {},
    userParams: {},
    thumbRef: null,
  });
  return { threadId: thread.id, sessionId: session.id };
}

async function userIdOf(admin: AporiaClient, learnerId: string): Promise<string> {
  const rows = await admin.db
    .select({ userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId));
  return requireRow(rows, "learner").userId;
}

async function pendingThreadTombstone(
  admin: AporiaClient,
  userId: string,
  threadId: string,
  status = "pending",
): Promise<string> {
  const rows = await admin.db
    .insert(erasures)
    .values({
      userId,
      scope: "thread",
      targetId: threadId,
      scopeHash: "pending",
      status,
      graceUntil: new Date(Date.now() + DAY_MS),
    })
    .returning({ id: erasures.id });
  return requireRow(rows, "erasure").id;
}

async function countEvents(admin: AporiaClient, sessionId: string): Promise<number> {
  const rows = await admin.db
    .select({ value: count() })
    .from(events)
    .where(eq(events.sessionId, sessionId));
  return requireRow(rows, "event count").value;
}

async function countMoments(admin: AporiaClient, threadId: string): Promise<number> {
  const rows = await admin.db
    .select({ value: count() })
    .from(moments)
    .where(eq(moments.threadId, threadId));
  return requireRow(rows, "moment count").value;
}

async function threadExists(admin: AporiaClient, threadId: string): Promise<boolean> {
  const rows = await admin.db
    .select({ id: threads.id })
    .from(threads)
    .where(eq(threads.id, threadId));
  return rows.length === 1;
}

describeWithDatabase("thread erasure purge (PostgreSQL)", (database) => {
  it("removes the target thread's events and moments and leaves the other threads and learners intact", async () => {
    const db = database();
    const { admin, repos } = db;
    const learnerA = await seedLearner(admin);
    const learnerB = await seedLearner(admin);
    const userA = await userIdOf(admin, learnerA);
    const target = await seedThread(db, learnerA);
    const survivor = await seedThread(db, learnerA);
    const other = await seedThread(db, learnerB);
    const erasureId = await pendingThreadTombstone(admin, userA, target.threadId);

    const outcome = await repos.erasure.purgeThread({
      erasureId,
      userId: userA,
      threadId: target.threadId,
      scopeHash: "hash-of-thread-scope",
      now: new Date(),
    });

    expect(outcome.status).toBe("completed");
    expect(await countEvents(admin, target.sessionId)).toBe(0);
    expect(await countMoments(admin, target.threadId)).toBe(0);
    expect(await threadExists(admin, target.threadId)).toBe(false);
    expect(await countEvents(admin, survivor.sessionId)).toBe(2);
    expect(await countMoments(admin, survivor.threadId)).toBe(1);
    expect(await threadExists(admin, survivor.threadId)).toBe(true);
    expect(await countEvents(admin, other.sessionId)).toBe(2);
    expect(await countMoments(admin, other.threadId)).toBe(1);
    expect(await threadExists(admin, other.threadId)).toBe(true);
    const learnerRows = await admin.db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.id, learnerA));
    expect(learnerRows).toHaveLength(1);
  });
});

describeWithDatabase("thread erasure of project graph nodes (PostgreSQL)", (database) => {
  it("scrubs the text of project graph nodes linked to the thread and keeps the node", async () => {
    const db = database();
    const { admin, repos } = db;
    const learnerId = await seedLearner(admin);
    const userId = await userIdOf(admin, learnerId);
    const target = await seedThread(db, learnerId);
    const [project] = await admin.db
      .insert(projects)
      .values({ ownerId: userId, mode: "research", title: "P" })
      .returning({ id: projects.id });
    const nodes = await admin.db
      .insert(graphNodes)
      .values({
        learnerId,
        projectId: requireRow(project ? [project] : [], "project").id,
        threadId: target.threadId,
        type: "claim",
        title: "secret thread words",
        body: { text: "secret thread words" },
        provenance: { quote: "secret thread words" },
        state: "open",
      })
      .returning({ id: graphNodes.id });
    const nodeId = requireRow(nodes, "node").id;
    const erasureId = await pendingThreadTombstone(admin, userId, target.threadId);

    await repos.erasure.purgeThread({
      erasureId,
      userId,
      threadId: target.threadId,
      scopeHash: "h",
      now: new Date(),
    });

    const rows = await admin.db.select().from(graphNodes).where(eq(graphNodes.id, nodeId));
    const node = requireRow(rows, "node");
    expect(node.threadId).toBeNull();
    expect(node.title).toBe("");
    expect(node.body).toBeNull();
    expect(node.provenance).toBeNull();
  });
});

describeWithDatabase("thread erasure audit (PostgreSQL)", (database) => {
  it("completes the tombstone with counts only: no user, target or thread identifiers", async () => {
    const db = database();
    const { admin, repos } = db;
    const learnerId = await seedLearner(admin);
    const userId = await userIdOf(admin, learnerId);
    const target = await seedThread(db, learnerId);
    const erasureId = await pendingThreadTombstone(admin, userId, target.threadId);

    const outcome = await repos.erasure.purgeThread({
      erasureId,
      userId,
      threadId: target.threadId,
      scopeHash: "hash-of-thread-scope",
      now: new Date(),
    });

    expect(outcome).toMatchObject({
      status: "completed",
      deleted: { "interaction.events": 2, "interaction.moments": 1 },
    });
    const [audit] = await admin.db.select().from(erasures).where(eq(erasures.id, erasureId));
    expect(audit).toMatchObject({
      status: "completed",
      userId: null,
      targetId: null,
      scopeHash: "hash-of-thread-scope",
    });
    expect(audit?.report).toMatchObject({ "interaction.events": 2, "interaction.moments": 1 });
    const serialized = JSON.stringify(audit?.report);
    for (const identifier of [userId, learnerId, target.threadId, target.sessionId]) {
      expect(serialized).not.toContain(identifier);
    }
  });
});

describeWithDatabase("thread erasure skips (PostgreSQL)", (database) => {
  it("does nothing when the tombstone is not pending or belongs to another account", async () => {
    const db = database();
    const { admin, repos } = db;
    const learnerId = await seedLearner(admin);
    const userId = await userIdOf(admin, learnerId);
    const otherLearner = await seedLearner(admin);
    const otherUserId = await userIdOf(admin, otherLearner);
    const target = await seedThread(db, learnerId);
    const cancelled = await pendingThreadTombstone(admin, userId, target.threadId, "cancelled");
    const foreign = await pendingThreadTombstone(admin, otherUserId, target.threadId);

    const cancelledOutcome = await repos.erasure.purgeThread({
      erasureId: cancelled,
      userId,
      threadId: target.threadId,
      scopeHash: "hash",
      now: new Date(),
    });
    const foreignOutcome = await repos.erasure.purgeThread({
      erasureId: foreign,
      userId,
      threadId: target.threadId,
      scopeHash: "hash",
      now: new Date(),
    });

    expect(cancelledOutcome).toEqual({ status: "skipped" });
    expect(foreignOutcome).toEqual({ status: "skipped" });
    expect(await countEvents(admin, target.sessionId)).toBe(2);
    expect(await countMoments(admin, target.threadId)).toBe(1);
    expect(await threadExists(admin, target.threadId)).toBe(true);
  });
});
