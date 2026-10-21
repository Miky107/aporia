import { drizzle } from "drizzle-orm/postgres-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import * as schema from "../schema/index";
import { composeDriver } from "./compose";
import { guardHandle, type HandleRules } from "./guard";
import { rowsOf } from "./result";
import type { DbDriver, Notifications, Row, ScriptRun } from "./types";

export interface PostgresDriverConfig {
  readonly url: string;
  readonly maxConnections?: number;
}

const DEFAULT_MAX_CONNECTIONS = 10;
const CLOSE_TIMEOUT_SECONDS = 5;

// unsafe and listen reach the pool or a dedicated connection; begin opens the transaction.
const POSTGRES_RULES: HandleRules = {
  blocked: ["unsafe", "listen", "reserve"],
  transactional: ["begin"],
};

function scriptRunOf(tx: TransactionSql): ScriptRun {
  return {
    exec: async (statement) => {
      await tx.unsafe(statement);
    },
    rows: async (statement, params = []): Promise<Row[]> =>
      rowsOf(await tx.unsafe(statement, [...params] as never[])),
  };
}

function listenerOf(client: Sql): Notifications["listen"] {
  return async (channel, onPayload) => {
    const subscription = await client.listen(channel, onPayload);
    return () => subscription.unlisten();
  };
}

/** postgres-js driver over a pool of `maxConnections` connections. Use max 1 only for one-shot jobs such as migrations. */
export function createPostgresDriver(config: PostgresDriverConfig): DbDriver {
  const handle = Symbol("postgres");
  const raw = postgres(config.url, { max: config.maxConnections ?? DEFAULT_MAX_CONNECTIONS });
  const client = guardHandle(raw, handle, POSTGRES_RULES);
  const orm = drizzle(client, { schema });
  return composeDriver({
    kind: "postgres",
    orm,
    listen: listenerOf(client),
    transactionScript: <T>(work: (run: ScriptRun) => Promise<T>): Promise<T> =>
      client.begin((tx) => work(scriptRunOf(tx))) as Promise<T>,
    close: async () => {
      await client.end({ timeout: CLOSE_TIMEOUT_SECONDS });
    },
  });
}
