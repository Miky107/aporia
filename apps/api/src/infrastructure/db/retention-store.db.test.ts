import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { createRepositories, rowsOf } from "@aporia/db";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestFieldCipher } from "./testing/cipher.js";
import { createJobQueue } from "../../application/jobs/queue.js";
import { RETENTION_JOB_OWNER_ID } from "../../application/lifecycle/retention-policy.js";
import {
  RETENTION_PURGE_JOB,
  runRetentionPurge,
  scheduleRetentionPurge,
} from "../../application/lifecycle/retention-purge.js";
import { createMemoryBlobStore } from "../memory/blob-store.js";
import { createDbJobStore } from "./job-store.js";
import { createDbRetentionStore } from "./retention-store.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const silentLogger = { debug() {}, info() {}, warn() {}, error() {} };

async function queuesOnePurgePerDay(database: TestDatabase): Promise<void> {
  const queue = createJobQueue({
    store: createDbJobStore(database.driver),
    clock: { now: () => new Date() },
    ids: { next: () => randomUUID() },
  });
  // A day far from any real run, so this test shares no dedupe key with the sweep test below.
  const runAt = new Date("2031-03-04T00:00:00.000Z");

  await scheduleRetentionPurge(queue, runAt);
  await scheduleRetentionPurge(queue, runAt);

  const rows = rowsOf<{ n: number }>(
    await database.admin.db.execute(
      sql`SELECT count(*)::int AS n FROM interaction.jobs WHERE kind = ${RETENTION_PURGE_JOB} AND dedupe_key = ${"retention.purge:2031-03-04"} AND owner_id = ${RETENTION_JOB_OWNER_ID}::uuid`,
    ),
  );
  expect(rows[0]?.n).toBe(1);
}

async function expiresDueExportsAcrossOwners(database: TestDatabase): Promise<void> {
  const repos = createRepositories(database.app.db, { cipher: createTestFieldCipher() });
  const blobs = createMemoryBlobStore();
  const now = new Date("2026-10-20T15:30:00.000Z");
  const queue = createJobQueue({
    store: createDbJobStore(database.driver),
    clock: { now: () => now },
    ids: { next: () => randomUUID() },
  });

  const dueOwner = randomUUID();
  const liveOwner = randomUUID();
  const due = (await repos.exports.createOpen({ ownerId: dueOwner, id: randomUUID(), now })).record;
  const live = (await repos.exports.createOpen({ ownerId: liveOwner, id: randomUUID(), now }))
    .record;
  const dueKey = `export-${due.id}.zip`;
  const liveKey = `export-${live.id}.zip`;
  await repos.exports.markReady(dueOwner, due.id, {
    blobKey: dueKey,
    sizeBytes: 3,
    sha256: "d".repeat(64),
    completedAt: new Date(now.getTime() - 8 * DAY_MS),
    expiresAt: new Date(now.getTime() - DAY_MS),
  });
  await repos.exports.markReady(liveOwner, live.id, {
    blobKey: liveKey,
    sizeBytes: 3,
    sha256: "e".repeat(64),
    completedAt: now,
    expiresAt: new Date(now.getTime() + 7 * DAY_MS),
  });
  await blobs.put(dueKey, Readable.from([new Uint8Array([1, 2, 3])]));
  await blobs.put(liveKey, Readable.from([new Uint8Array([1, 2, 3])]));

  const report = await runRetentionPurge({
    store: createDbRetentionStore(database.driver.orm),
    exports: repos.exports,
    blobs,
    jobs: queue,
    clock: { now: () => now },
    logger: silentLogger,
  });

  expect(report.exportsExpired).toBeGreaterThanOrEqual(1);
  expect(report.exportFailures).toBe(0);
  expect(await blobs.open(dueKey)).toBeUndefined();
  const expired = await repos.exports.findById(dueOwner, due.id);
  expect(expired?.status).toBe("expired");
  expect(expired?.blobKey).toBeNull();

  expect(await blobs.open(liveKey)).toBeDefined();
  const untouched = await repos.exports.findById(liveOwner, live.id);
  expect(untouched?.status).toBe("ready");
  expect(untouched?.blobKey).toBe(liveKey);
}

describe.skipIf(!isDockerAvailable())(
  `retention store (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;

    beforeAll(async () => {
      database = await startTestDatabase();
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, TEST_TIMEOUT);

    it(
      "queues one purge per UTC day however many schedulers ask for it",
      () => queuesOnePurgePerDay(database),
      TEST_TIMEOUT,
    );

    it(
      "expires a due export through the cross-owner sweep, deletes its blob, and leaves an in-date export alone",
      () => expiresDueExportsAcrossOwners(database),
      TEST_TIMEOUT,
    );
  },
);
