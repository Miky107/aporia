import type { SQLWrapper } from "drizzle-orm";
import type { AporiaDriverDb, AporiaTx } from "./aporia-db";

export type DriverKind = "postgres" | "pglite";

export type Row = Record<string, unknown>;

export type NotificationHandler = (payload: string) => void;

export type Unlisten = () => Promise<void>;

export interface Notifications {
  /**
   * Subscribes to a channel and resolves to the unsubscribe function. Must not be called from inside a
   * transaction callback: the guard rejects it with NestedHandleError.
   */
  listen(channel: string, onPayload: NotificationHandler): Promise<Unlisten>;
  /** Sends a notification with `SELECT pg_notify(...)`, which both drivers support. */
  notify(channel: string, payload: string): Promise<void>;
}

/** Raw statements run inside a transactionScript. Used for DDL and the migration runner's bookkeeping. */
export interface ScriptRun {
  /** Runs statement text with no bound parameters. The text may hold several statements; results are discarded. */
  exec(statement: string): Promise<void>;
  /** Runs one statement with bound parameters and returns its rows. */
  rows(statement: string, params?: readonly unknown[]): Promise<Row[]>;
}

export interface DbDriver {
  readonly kind: DriverKind;
  /** Drizzle handle over the driver's client. Use only outside transaction callbacks; inside, use `tx`. */
  readonly orm: AporiaDriverDb;
  readonly notifications: Notifications;
  /** One transaction. Reaching back to this driver's handle from `work` rejects with NestedHandleError. */
  transaction<T>(work: (tx: AporiaTx) => Promise<T>): Promise<T>;
  /** One transaction over raw statements, for DDL and multi-statement SQL that the query builder cannot express. */
  transactionScript<T>(work: (run: ScriptRun) => Promise<T>): Promise<T>;
  /** Runs SQL outside a transaction and returns the rows on both drivers. */
  execute(query: SQLWrapper | string): Promise<Row[]>;
  close(): Promise<void>;
}
