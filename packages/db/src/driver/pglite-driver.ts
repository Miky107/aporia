import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { openPglite, type PgliteOpenOptions } from "../pglite/pglite-open";
import * as schema from "../schema/index";
import { composeDriver } from "./compose";
import { guardHandle, type HandleRules } from "./guard";
import type { DbDriver, Notifications, Row, ScriptRun } from "./types";

export type PgliteDriverConfig = PgliteOpenOptions;

// PGlite has one connection. query, exec and listen queue behind an open transaction, so the guard rejects them there.
const PGLITE_RULES: HandleRules = {
  blocked: ["query", "exec", "listen", "unlisten"],
  transactional: ["transaction"],
};

function scriptRunOf(tx: Transaction): ScriptRun {
  return {
    exec: async (statement) => {
      await tx.exec(statement);
    },
    rows: async (statement, params = []): Promise<Row[]> =>
      (await tx.query<Row>(statement, [...params])).rows,
  };
}

function listenerOf(client: PGlite): Notifications["listen"] {
  return async (channel, onPayload) => {
    const stop = await client.listen(channel, onPayload);
    return () => stop();
  };
}

/**
 * PGlite driver (desktop) with vector and citext loaded. The database is opened, not migrated: call applyMigrations
 * from migrations/runner.ts to bring it to the current schema.
 */
export async function createPgliteDriver(config: PgliteDriverConfig = {}): Promise<DbDriver> {
  const handle = Symbol("pglite");
  const raw = await openPglite(config);
  const client = guardHandle(raw, handle, PGLITE_RULES);
  const orm = drizzle(client, { schema });
  return composeDriver({
    kind: "pglite",
    orm,
    listen: listenerOf(client),
    transactionScript: (work) => client.transaction((tx) => work(scriptRunOf(tx))),
    close: () => client.close(),
  });
}
