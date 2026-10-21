import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import type { AporiaDriverDb } from "../../../client";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../../../testing/fixtures";
import { learnerEdges } from "../../../schema/graph/edges";
import { learnerNodes } from "../../../schema/graph/nodes";
import { invocations } from "../../../schema/ai/invocations";
import type { NewInvocation } from "../../ports/ai-invocation-repository";
import { createDrizzleRetentionRepository } from "./retention-repository";

const DAY_MS = 24 * 60 * 60 * 1000;

function invocationInput(): NewInvocation {
  return {
    sessionId: null,
    eventId: null,
    taskId: "retention.test",
    promptId: "retention.test",
    promptVersion: 1,
    templateHash: "template-hash",
    provider: "test",
    modelId: "test-model",
    modelVersion: null,
    inputHash: randomUUID(),
    requestHash: randomUUID(),
    outputHash: null,
    inputTokens: 1,
    outputTokens: 1,
    cachedTokens: null,
    costMicroUsd: 1,
    latencyMs: 1,
    outcome: "ok",
    errorCode: null,
  };
}

/** Cites one invocation from a graph node and another from a graph edge, so the purge must keep both. */
async function citeFromGraph(
  db: AporiaDriverDb,
  learnerId: string,
  eventId: string,
  cited: { readonly node: string; readonly edge: string },
): Promise<void> {
  const nodeId = randomUUID();
  const targetId = randomUUID();
  await db.insert(learnerNodes).values([
    {
      id: nodeId,
      learnerId,
      kind: "concept",
      title: "cited by node",
      origin: "test",
      sourceEventId: eventId,
      aiInvocationId: cited.node,
    },
    {
      id: targetId,
      learnerId,
      kind: "concept",
      title: "edge target",
      origin: "test",
      sourceEventId: eventId,
    },
  ]);
  await db.insert(learnerEdges).values({
    id: randomUUID(),
    learnerId,
    kind: "relates_to",
    fromId: nodeId,
    toId: targetId,
    origin: "test",
    sourceEventId: eventId,
    aiInvocationId: cited.edge,
  });
}

describeWithDatabase("retention repository: AI invocations", (database) => {
  it("purges AI invocations older than the cutoff that nothing cites, and keeps the rest", async () => {
    const { admin, app, repos } = database();
    const retention = createDrizzleRetentionRepository(app.db);
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const eventId = await recordEvent(repos, learnerId, session.id);

    const now = Date.now();
    const cutoff = new Date(now - 180 * DAY_MS);
    const old = new Date(now - 200 * DAY_MS);

    const oldUncited = await repos.invocations.record(learnerId, invocationInput());
    const recent = await repos.invocations.record(learnerId, invocationInput());
    const oldCitedByNode = await repos.invocations.record(learnerId, invocationInput());
    const oldCitedByEdge = await repos.invocations.record(learnerId, invocationInput());

    for (const row of [oldUncited, oldCitedByNode, oldCitedByEdge]) {
      await admin.db.update(invocations).set({ createdAt: old }).where(eq(invocations.id, row.id));
    }
    await citeFromGraph(admin.db, learnerId, eventId, {
      node: oldCitedByNode.id,
      edge: oldCitedByEdge.id,
    });

    const removed = await retention.purgeAiInvocationsBefore(cutoff);

    expect(removed).toBeGreaterThanOrEqual(1);
    const survivors = await admin.db
      .select({ id: invocations.id })
      .from(invocations)
      .where(eq(invocations.learnerId, learnerId));
    const survivorIds = survivors.map((row) => row.id);
    expect(survivorIds).not.toContain(oldUncited.id);
    expect(survivorIds).toContain(recent.id);
    expect(survivorIds).toContain(oldCitedByNode.id);
    expect(survivorIds).toContain(oldCitedByEdge.id);
  });
});

describeWithDatabase("retention repository: exports", (database) => {
  it("lists only ready exports whose expiry has passed, and marking one expired clears its blob", async () => {
    const { app, repos } = database();
    const retention = createDrizzleRetentionRepository(app.db);
    const now = new Date();

    const expiredOwner = randomUUID();
    const liveOwner = randomUUID();
    const queuedOwner = randomUUID();

    const expired = (
      await repos.exports.createOpen({ ownerId: expiredOwner, id: randomUUID(), now })
    ).record;
    await repos.exports.markReady(expiredOwner, expired.id, {
      blobKey: `exports/${expired.id}.zip`,
      sizeBytes: 10,
      sha256: "a".repeat(64),
      completedAt: new Date(now.getTime() - 8 * DAY_MS),
      expiresAt: new Date(now.getTime() - DAY_MS),
    });

    const live = (await repos.exports.createOpen({ ownerId: liveOwner, id: randomUUID(), now }))
      .record;
    await repos.exports.markReady(liveOwner, live.id, {
      blobKey: `exports/${live.id}.zip`,
      sizeBytes: 10,
      sha256: "b".repeat(64),
      completedAt: now,
      expiresAt: new Date(now.getTime() + 7 * DAY_MS),
    });

    const queued = (await repos.exports.createOpen({ ownerId: queuedOwner, id: randomUUID(), now }))
      .record;

    const due = await retention.listExpiredExports(now, 1000);
    const dueIds = due.map((row) => row.exportId);
    expect(dueIds).toContain(expired.id);
    expect(dueIds).not.toContain(live.id);
    expect(dueIds).not.toContain(queued.id);

    const ref = due.find((row) => row.exportId === expired.id);
    expect(ref).toEqual({
      exportId: expired.id,
      ownerId: expiredOwner,
      blobKey: `exports/${expired.id}.zip`,
    });

    await repos.exports.markExpired(expiredOwner, expired.id);
    const after = await repos.exports.findById(expiredOwner, expired.id);
    expect(after?.status).toBe("expired");
    expect(after?.blobKey).toBeNull();

    const dueAfter = await retention.listExpiredExports(now, 1000);
    expect(dueAfter.map((row) => row.exportId)).not.toContain(expired.id);

    const untouched = await repos.exports.findById(liveOwner, live.id);
    expect(untouched?.status).toBe("ready");
    expect(untouched?.blobKey).toBe(`exports/${live.id}.zip`);
  });
});
