import { type SQL, count, eq, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { expect, it } from "vitest";
import type { AporiaClient } from "../client";
import { activities } from "../schema/interaction/activities";
import { annotations } from "../schema/interaction/annotations";
import { events } from "../schema/interaction/events";
import { momentPins } from "../schema/interaction/moment_pins";
import { moments } from "../schema/interaction/moments";
import { reflections } from "../schema/interaction/reflections";
import { learners } from "../schema/learner/learners";
import { artifactVersions } from "../schema/project/artifact_versions";
import { artifacts } from "../schema/project/artifacts";
import { experiments } from "../schema/project/experiments";
import { graphNodes } from "../schema/project/graph_nodes";
import { projects } from "../schema/project/projects";
import { protocolSnapshots } from "../schema/project/protocol_snapshots";
import { consentEvents, dataExports, erasures } from "../schema/security/privacy";
import { providerCredentials } from "../schema/security/provider_credentials";
import { type TestDatabase, describeWithDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { recordEvent, seedLearner, startSession, startThread } from "../testing/fixtures";
import { requireRow } from "./_shared/rows";
import { withUserScope } from "./_shared/scope";
import { beforeAppendOnlySteps } from "./adapters/drizzle/account-erasure-learner";
import type { AccountErasureInput, AccountErasureOutcome } from "./ports/erasure-repository";

// ADR-025: an account erasure job runs eraseAccount once. These tests run it against the real schema as aporia_app,
// with the RLS scopes the job uses, and check the rows it removes, the rows it keeps, and the audit row it leaves.
const DAY_MS = 24 * 60 * 60 * 1000;

type CompletedErasure = Extract<AccountErasureOutcome, { status: "completed" }>;

interface SeededAccount {
  readonly userId: string;
  readonly learnerId: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly momentId: string;
  readonly erasureId: string;
}

async function seedAccount(database: TestDatabase): Promise<SeededAccount> {
  const { admin, repos } = database;
  const learnerId = await seedLearner(admin);
  const learnerRows = await admin.db
    .select({ userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId));
  const userId = requireRow(learnerRows, "seeded learner").userId;
  const thread = await startThread(repos, learnerId);
  const session = await startSession(repos, learnerId, thread.id);
  const turn = await recordEvent(repos, learnerId, session.id);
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
  const momentRows = await admin.db
    .select({ id: moments.id })
    .from(moments)
    .where(eq(moments.threadId, thread.id));
  await addAccountRows(admin, userId);
  const erasureRows = await admin.db
    .insert(erasures)
    .values({
      userId,
      scope: "account",
      scopeHash: "pending",
      status: "pending",
      graceUntil: new Date(Date.now() + DAY_MS),
    })
    .returning({ id: erasures.id });
  return {
    userId,
    learnerId,
    threadId: thread.id,
    sessionId: session.id,
    momentId: requireRow(momentRows, "moment").id,
    erasureId: requireRow(erasureRows, "erasure").id,
  };
}

function completed(outcome: AccountErasureOutcome): CompletedErasure {
  if (outcome.status !== "completed") {
    throw new Error(`expected a completed erasure, got ${outcome.status}`);
  }
  return outcome;
}

// Rows that reference the account's events and moments, written with the superuser connection. The purge must delete
// them before security.erase_learner_append_only runs, or the function's DELETEs fail on the foreign keys.
async function addMomentDependents(admin: AporiaClient, seeded: SeededAccount): Promise<void> {
  const eventRows = await admin.db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.learnerId, seeded.learnerId));
  const eventId = requireRow(eventRows, "event").id;
  await admin.db
    .insert(annotations)
    .values({ momentId: seeded.momentId, layer: { kind: "highlight" }, author: "learner" });
  await admin.db.insert(momentPins).values({
    sourceEventId: eventId,
    learnerId: seeded.learnerId,
    threadId: seeded.threadId,
    momentId: seeded.momentId,
    name: "Pin",
    pinnedAt: new Date(),
  });
  await admin.db
    .insert(reflections)
    .values({ sessionId: seeded.sessionId, fromEventId: eventId, summary: "Reflection" });
  await admin.db
    .insert(activities)
    .values({ sessionId: seeded.sessionId, momentId: seeded.momentId, schema: { kind: "quiz" } });
}

async function dependentCounts(
  admin: AporiaClient,
  seeded: SeededAccount,
): Promise<Record<string, number>> {
  return {
    annotations: await countWhere(admin, annotations, eq(annotations.momentId, seeded.momentId)),
    momentPins: await countWhere(admin, momentPins, eq(momentPins.learnerId, seeded.learnerId)),
    reflections: await countWhere(admin, reflections, eq(reflections.sessionId, seeded.sessionId)),
    activities: await countWhere(admin, activities, eq(activities.sessionId, seeded.sessionId)),
  };
}

interface ProjectRecords {
  readonly experimentId: string;
  readonly artifactId: string;
  readonly versionId: string;
  readonly snapshotId: string;
}

// One project of the account: a graph node of the learner, an experiment whose snapshot it points at, and an artifact
// whose current version is its only version. Written with the superuser connection.
async function addProjectRecords(
  admin: AporiaClient,
  seeded: SeededAccount,
): Promise<ProjectRecords> {
  const projectId = requireRow(
    await admin.db
      .insert(projects)
      .values({ ownerId: seeded.userId, mode: "research", title: "Study" })
      .returning({ id: projects.id }),
    "project",
  ).id;
  const nodeId = requireRow(
    await admin.db
      .insert(graphNodes)
      .values({
        learnerId: seeded.learnerId,
        projectId,
        type: "question",
        title: "Question",
        state: "open",
      })
      .returning({ id: graphNodes.id }),
    "graph node",
  ).id;
  const experimentId = requireRow(
    await admin.db
      .insert(experiments)
      .values({ projectId, nodeId, status: "running" })
      .returning({ id: experiments.id }),
    "experiment",
  ).id;
  const snapshotId = requireRow(
    await admin.db
      .insert(protocolSnapshots)
      .values({ experimentId, content: { arm: "control" } })
      .returning({ id: protocolSnapshots.id }),
    "protocol snapshot",
  ).id;
  await admin.db
    .update(experiments)
    .set({ protocolSnapshotId: snapshotId })
    .where(eq(experiments.id, experimentId));
  const { artifactId, versionId } = await addArtifactVersion(admin, projectId);
  return { experimentId, artifactId, versionId, snapshotId };
}

// An artifact of the project whose only version is its current one.
async function addArtifactVersion(
  admin: AporiaClient,
  projectId: string,
): Promise<{ readonly artifactId: string; readonly versionId: string }> {
  const artifactId = requireRow(
    await admin.db
      .insert(artifacts)
      .values({ projectId, kind: "note" })
      .returning({ id: artifacts.id }),
    "artifact",
  ).id;
  const versionId = requireRow(
    await admin.db
      .insert(artifactVersions)
      .values({ artifactId, storageRef: `store/${artifactId}`, hash: "h1" })
      .returning({ id: artifactVersions.id }),
    "artifact version",
  ).id;
  await admin.db
    .update(artifacts)
    .set({ currentVersionId: versionId })
    .where(eq(artifacts.id, artifactId));
  return { artifactId, versionId };
}

async function snapshotPointer(admin: AporiaClient, experimentId: string): Promise<string | null> {
  const rows = await admin.db
    .select({ snapshotId: experiments.protocolSnapshotId })
    .from(experiments)
    .where(eq(experiments.id, experimentId));
  return requireRow(rows, "experiment").snapshotId;
}

const countVersions = (admin: AporiaClient, id: string): Promise<number> =>
  scalar(
    admin.db.select({ value: count() }).from(artifactVersions).where(eq(artifactVersions.id, id)),
  );

const countSnapshots = (admin: AporiaClient, id: string): Promise<number> =>
  scalar(
    admin.db.select({ value: count() }).from(protocolSnapshots).where(eq(protocolSnapshots.id, id)),
  );

// Rows that the purge reaches without going through the learner's thread, written with the superuser connection.
async function addAccountRows(admin: AporiaClient, userId: string): Promise<void> {
  await admin.db
    .insert(providerCredentials)
    .values({ userId, provider: "anthropic", encryptedKey: "ciphertext" });
  await admin.db
    .insert(dataExports)
    .values({ userId, status: "ready", blobKey: `exports/${userId}.zip` });
  await admin.db
    .insert(consentEvents)
    .values({ userId, purpose: "product_email", granted: true, policyVersion: 1 });
  await admin.db.insert(projects).values({ ownerId: userId, mode: "research", title: "Project" });
}

function erasureInput(seeded: SeededAccount): AccountErasureInput {
  return {
    erasureId: seeded.erasureId,
    userId: seeded.userId,
    scopeHash: "hash-account",
    now: new Date(),
  };
}

async function scalar(rows: Promise<{ value: number }[]>): Promise<number> {
  const [row] = await rows;
  return row?.value ?? 0;
}

function countWhere(admin: AporiaClient, table: PgTable, where: SQL): Promise<number> {
  return scalar(admin.db.select({ value: count() }).from(table).where(where));
}

const countEvents = (admin: AporiaClient, learnerId: string): Promise<number> =>
  scalar(admin.db.select({ value: count() }).from(events).where(eq(events.learnerId, learnerId)));

const countMoments = (admin: AporiaClient, threadId: string): Promise<number> =>
  scalar(admin.db.select({ value: count() }).from(moments).where(eq(moments.threadId, threadId)));

const countLearners = (admin: AporiaClient, learnerId: string): Promise<number> =>
  scalar(admin.db.select({ value: count() }).from(learners).where(eq(learners.id, learnerId)));

// Account-owned rows the purge must remove (or, for a kept account, must not touch).
async function countAccountRows(
  admin: AporiaClient,
  userId: string,
): Promise<Record<string, number>> {
  return {
    dataExports: await countWhere(admin, dataExports, eq(dataExports.userId, userId)),
    providerCredentials: await countWhere(
      admin,
      providerCredentials,
      eq(providerCredentials.userId, userId),
    ),
    consentEvents: await countWhere(admin, consentEvents, eq(consentEvents.userId, userId)),
    projects: await countWhere(admin, projects, eq(projects.ownerId, userId)),
  };
}

function describePurge(database: () => TestDatabase): void {
  it("erases every account-owned row and reports the blob keys and the combined append-only count", async () => {
    const db = database();
    const seeded = await seedAccount(db);
    const eventsBefore = await countEvents(db.admin, seeded.learnerId);
    const momentsBefore = await countMoments(db.admin, seeded.threadId);

    const outcome = await db.repos.erasure.eraseAccount(erasureInput(seeded));

    expect(outcome.status).toBe("completed");
    if (outcome.status !== "completed") {
      throw new Error("expected a completed erasure");
    }
    expect(outcome.blobKeys).toEqual([`exports/${seeded.userId}.zip`]);
    expect(outcome.shredded).toBe(true);
    expect(outcome.deleted["interaction.events_and_moments"]).toBe(eventsBefore + momentsBefore);
    expect(await countEvents(db.admin, seeded.learnerId)).toBe(0);
    expect(await countLearners(db.admin, seeded.learnerId)).toBe(0);
    expect(await countAccountRows(db.admin, seeded.userId)).toEqual({
      dataExports: 0,
      providerCredentials: 0,
      consentEvents: 0,
      projects: 0,
    });
  });

  it("tombstones the audit row: no user or target identifiers, counts only in the report", async () => {
    const db = database();
    const seeded = await seedAccount(db);

    await db.repos.erasure.eraseAccount(erasureInput(seeded));

    const auditRows = await db.admin.db
      .select()
      .from(erasures)
      .where(eq(erasures.id, seeded.erasureId));
    const audit = requireRow(auditRows, "erasure audit row");
    expect(audit.status).toBe("completed");
    expect(audit.userId).toBeNull();
    expect(audit.targetId).toBeNull();
    expect(audit.scopeHash).toBe("hash-account");
    expect(audit.completedAt).not.toBeNull();
    const serialised = JSON.stringify(audit);
    expect(serialised).not.toContain(seeded.userId);
    expect(serialised).not.toContain(seeded.learnerId);
    expect(serialised).not.toContain(seeded.threadId);
    expect(serialised).not.toMatch(/email|username|displayName/i);
    expect(audit.report).not.toBeNull();
    expect(Object.values(audit.report ?? {}).every((value) => typeof value === "number")).toBe(
      true,
    );
  });

  it("is a no-op on rerun: the second call is skipped and changes nothing", async () => {
    const db = database();
    const seeded = await seedAccount(db);
    await db.repos.erasure.eraseAccount(erasureInput(seeded));

    const rerun = await db.repos.erasure.eraseAccount(erasureInput(seeded));

    expect(rerun).toEqual({ status: "skipped" });
    const rows = await db.admin.db
      .select({ status: erasures.status })
      .from(erasures)
      .where(eq(erasures.id, seeded.erasureId));
    expect(requireRow(rows, "erasure").status).toBe("completed");
  });
}

// The append-only erasure runs after the rows that reference events and moments are gone. These tests pin that order.
// Threads point at moments only through last_moment_id, which erase_learner_append_only clears itself.
const CLEARED_BY_APPEND_ONLY_FUNCTION = new Set([
  "interaction.events",
  "interaction.moments",
  "interaction.threads",
]);
const SOME_LEARNER_ID = "00000000-0000-4000-8000-000000000001";

function describeAppendOnlyOrder(database: () => TestDatabase): void {
  it("removes the moment dependents before the append-only erasure, so the purge completes", async () => {
    const db = database();
    const seeded = await seedAccount(db);
    await addMomentDependents(db.admin, seeded);
    expect(await dependentCounts(db.admin, seeded)).toEqual({
      annotations: 1,
      momentPins: 1,
      reflections: 1,
      activities: 1,
    });
    const eventsBefore = await countEvents(db.admin, seeded.learnerId);
    const momentsBefore = await countMoments(db.admin, seeded.threadId);

    const outcome = completed(await db.repos.erasure.eraseAccount(erasureInput(seeded)));

    expect(outcome.deleted["interaction.events_and_moments"]).toBe(eventsBefore + momentsBefore);
    expect(await dependentCounts(db.admin, seeded)).toEqual({
      annotations: 0,
      momentPins: 0,
      reflections: 0,
      activities: 0,
    });
    expect(await countEvents(db.admin, seeded.learnerId)).toBe(0);
  });

  it("plans a delete for every table with a foreign key into events or moments", async () => {
    const { admin } = database();
    const rows = await admin.db.execute<{ referencing: string }>(sql`
      SELECT DISTINCT n.nspname || '.' || c.relname AS referencing
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_class target ON target.oid = con.confrelid
      JOIN pg_namespace tn ON tn.oid = target.relnamespace
      WHERE con.contype = 'f' AND tn.nspname = 'interaction' AND target.relname IN ('events', 'moments')
    `);
    expect(rows.length).toBeGreaterThan(0);
    const planned = new Set(beforeAppendOnlySteps(SOME_LEARNER_ID).map((step) => step.label));
    const unplanned = rows
      .map((row) => row.referencing)
      .filter((key) => !CLEARED_BY_APPEND_ONLY_FUNCTION.has(key) && !planned.has(key));
    expect(unplanned).toEqual([]);
  });
}

// The project's append-only rows (artifact versions and protocol snapshots) go through the user-scoped eraser function.
// Another account's rows in the same tables must not change.
function describeProjectRows(database: () => TestDatabase): void {
  it("erases the account's artifact versions and protocol snapshots and leaves another account's untouched", async () => {
    const db = database();
    const erased = await seedAccount(db);
    const kept = await seedAccount(db);
    const erasedRecords = await addProjectRecords(db.admin, erased);
    const keptRecords = await addProjectRecords(db.admin, kept);

    const outcome = completed(await db.repos.erasure.eraseAccount(erasureInput(erased)));

    expect(outcome.deleted["project.artifact_versions"]).toBe(1);
    expect(outcome.deleted["project.protocol_snapshots"]).toBe(1);
    expect(await countVersions(db.admin, erasedRecords.versionId)).toBe(0);
    expect(await countSnapshots(db.admin, erasedRecords.snapshotId)).toBe(0);
    expect(await countVersions(db.admin, keptRecords.versionId)).toBe(1);
    expect(await countSnapshots(db.admin, keptRecords.snapshotId)).toBe(1);
    expect(await snapshotPointer(db.admin, keptRecords.experimentId)).toBe(keptRecords.snapshotId);
  });
}

function describeGuards(database: () => TestDatabase): void {
  it("skips an erasure that was cancelled during the grace period and touches nothing", async () => {
    const db = database();
    const seeded = await seedAccount(db);
    await db.admin.db
      .update(erasures)
      .set({ status: "cancelled" })
      .where(eq(erasures.id, seeded.erasureId));

    const outcome = await db.repos.erasure.eraseAccount(erasureInput(seeded));

    expect(outcome).toEqual({ status: "skipped" });
    expect(await countLearners(db.admin, seeded.learnerId)).toBe(1);
    expect(await countAccountRows(db.admin, seeded.userId)).toMatchObject({
      providerCredentials: 1,
      projects: 1,
    });
  });

  it("refuses to erase another user's project rows from the app role, and deletes nothing", async () => {
    const db = database();
    const owner = await seedAccount(db);
    const other = await seedAccount(db);
    const records = await addProjectRecords(db.admin, owner);

    await expectDbError(
      withUserScope(db.app.db, other.userId, (tx) =>
        tx.execute(sql`SELECT security.erase_user_project_append_only(${owner.userId}::uuid)`),
      ),
      /scope does not match/,
    );
    expect(await countVersions(db.admin, records.versionId)).toBe(1);
    expect(await countSnapshots(db.admin, records.snapshotId)).toBe(1);
  });

  it("leaves other accounts intact", async () => {
    const db = database();
    const erased = await seedAccount(db);
    const kept = await seedAccount(db);

    await db.repos.erasure.eraseAccount(erasureInput(erased));

    expect(await countLearners(db.admin, kept.learnerId)).toBe(1);
    expect(await countEvents(db.admin, kept.learnerId)).toBeGreaterThan(0);
    expect(await countAccountRows(db.admin, kept.userId)).toMatchObject({
      providerCredentials: 1,
      projects: 1,
    });
  });
}

describeWithDatabase("account erasure (ADR-025, PostgreSQL)", (database) => {
  describePurge(database);
  describeAppendOnlyOrder(database);
  describeProjectRows(database);
  describeGuards(database);
});
