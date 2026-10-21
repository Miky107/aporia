import { sql } from "drizzle-orm";
import type { AporiaDriverDb, AporiaTx } from "./aporia-db";
import { rowsOf } from "./result";
import type { DbDriver, DriverKind, Notifications, ScriptRun } from "./types";

// The parts that differ per driver. Everything else (execute, notify, transaction) is the same drizzle call on both.
export interface DriverParts {
  readonly kind: DriverKind;
  readonly orm: AporiaDriverDb;
  readonly listen: Notifications["listen"];
  readonly transactionScript: <T>(work: (run: ScriptRun) => Promise<T>) => Promise<T>;
  readonly close: () => Promise<void>;
}

export function composeDriver(parts: DriverParts): DbDriver {
  const { orm } = parts;
  return {
    kind: parts.kind,
    orm,
    notifications: {
      listen: parts.listen,
      notify: async (channel, payload) => {
        await orm.execute(sql`SELECT pg_notify(${channel}, ${payload})`);
      },
    },
    transaction: <T>(work: (tx: AporiaTx) => Promise<T>): Promise<T> => orm.transaction(work),
    transactionScript: parts.transactionScript,
    execute: async (query) => rowsOf(await orm.execute(query)),
    close: parts.close,
  };
}
