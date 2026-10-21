import { afterAll, beforeAll, describe, inject } from "vitest";
import { type AporiaClient, createClient } from "../client";
import { createRepositories } from "../repositories/index";
import { createTestCipher } from "./test-cipher";
import type { Repositories } from "../repositories/ports/repositories";
import { SKIP_REASON } from "./docker";

export interface TestDatabase {
  // Runs as the RLS-subject login role.
  readonly app: AporiaClient;
  // Superuser connection for seeding and trigger checks.
  readonly admin: AporiaClient;
  readonly repos: Repositories;
}

// Registers a suite that needs PostgreSQL. Skips (with the reason in the title) when Docker is absent.
export function describeWithDatabase(
  name: string,
  body: (database: () => TestDatabase) => void,
): void {
  const urls = inject("testDatabase");
  if (urls === null) {
    describe.skip(`${name} [skipped: ${SKIP_REASON}]`, () => {
      body(() => {
        throw new Error("database suite skipped");
      });
    });
    return;
  }
  describe(name, () => {
    let database: TestDatabase | undefined;
    beforeAll(() => {
      const app = createClient(urls.appUrl, { maxConnections: 5 });
      const admin = createClient(urls.adminUrl, { maxConnections: 2 });
      database = { app, admin, repos: createRepositories(app.db, { cipher: createTestCipher() }) };
    });
    afterAll(async () => {
      await Promise.all([database?.app.close(), database?.admin.close()]);
    });
    body(() => {
      if (database === undefined) {
        throw new Error("database is not initialised");
      }
      return database;
    });
  });
}
