import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { describeRateLimitContract } from "../../test-support/rate-limit-contract.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "../db/testing/postgres.js";
import { createPostgresRateLimitStore, type PostgresRateLimitStore } from "./postgres-store.js";

const SETUP_TIMEOUT = 180_000;

describe.skipIf(!isDockerAvailable())(
  `postgres rate limit store ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase | undefined;
    let store: PostgresRateLimitStore | undefined;

    const current = (): PostgresRateLimitStore => {
      if (store === undefined) throw new Error("rate limit store is not initialised");
      return store;
    };

    beforeAll(async () => {
      database = await startTestDatabase();
      store = createPostgresRateLimitStore(database.app.db);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database?.stop();
    });

    describeRateLimitContract("postgres", current);

    it("prunes buckets not updated since the cutoff, so their next take starts full", async () => {
      const key = `prune:${randomUUID()}`;
      const spec = { capacity: 1, refillPerSecond: 0 };
      expect((await current().take(key, spec, 5_000)).allowed).toBe(true);
      expect((await current().take(key, spec, 5_000)).allowed).toBe(false);
      expect(await current().pruneUpdatedBefore(5_001)).toBeGreaterThanOrEqual(1);
      expect((await current().take(key, spec, 5_000)).allowed).toBe(true);
    });
  },
);
