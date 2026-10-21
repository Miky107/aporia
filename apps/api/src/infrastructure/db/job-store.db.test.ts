import { randomUUID } from "node:crypto";
import { rowsOf } from "@aporia/db";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jobStoreContract } from "../../test-support/job-store-contract.js";
import { createDbJobStore } from "./job-store.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

describe.skipIf(!isDockerAvailable())(
  `job store (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;

    beforeAll(async () => {
      database = await startTestDatabase();
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, TEST_TIMEOUT);

    jobStoreContract(() => createDbJobStore(database.driver));

    it(
      "keeps rows invisible to a read that sets no owner",
      async () => {
        const store = createDbJobStore(database.driver);
        const ownerId = randomUUID();
        const now = new Date();
        const { job } = await store.insert({
          id: randomUUID(),
          kind: "rls.probe",
          ownerId,
          payload: {},
          runAt: now,
          maxAttempts: 1,
          dedupeKey: null,
          createdAt: now,
        });
        expect(await store.find(ownerId, job.id)).not.toBeNull();
        const rows = rowsOf<{ n: number }>(
          await database.app.db.execute(sql`SELECT count(*)::int AS n FROM interaction.jobs`),
        );
        expect(rows[0]?.n).toBe(0);
      },
      TEST_TIMEOUT,
    );
  },
);
