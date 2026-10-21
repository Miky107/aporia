import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  materialFixture,
  materialsStoreContract,
} from "../../test-support/materials-store-contract.js";
import { createDbMaterialsStore } from "./materials-store.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

describe.skipIf(!isDockerAvailable())(
  `materials store (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;

    beforeAll(async () => {
      database = await startTestDatabase();
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, TEST_TIMEOUT);

    materialsStoreContract(() => createDbMaterialsStore(database.app.db));

    it(
      "keeps rows invisible to a read that sets no owner",
      async () => {
        const store = createDbMaterialsStore(database.app.db);
        const ownerId = randomUUID();
        const { material } = await store.createOrFind(materialFixture(ownerId));
        expect(await store.get(ownerId, material.id)).toMatchObject({ id: material.id });
        const rows = await database.app.db.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM materials.documents`,
        );
        expect(rows[0]?.n).toBe(0);
      },
      TEST_TIMEOUT,
    );
  },
);
