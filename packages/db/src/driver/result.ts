import type { SQLWrapper } from "drizzle-orm";
import type { Row } from "./types";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Rows from a drizzle execute() result. postgres-js returns the row array itself; PGlite returns
 * `{ rows, fields, affectedRows }`. Both shapes are accepted here so callers never branch on the driver.
 */
export function rowsOf<T = Row>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  if (isObject(result) && Array.isArray(result.rows)) return result.rows as T[];
  throw new TypeError("unrecognised query result: expected a row array or an object with rows");
}

/**
 * Affected-row count of a write (insert, update, delete, or INSERT ... SELECT). postgres-js exposes `count`,
 * PGlite exposes `affectedRows`.
 */
export function rowCountOf(result: unknown): number {
  if (isObject(result)) {
    if (typeof result.count === "number") return result.count;
    if (typeof result.affectedRows === "number") return result.affectedRows;
  }
  throw new TypeError("unrecognised write result: no affected-row count");
}

/** A db or tx handle. Both drizzle handles satisfy this structurally. */
export interface QueryHandle {
  execute(query: SQLWrapper | string): PromiseLike<unknown>;
}

/** Runs a statement on a db or tx handle and returns its rows, whichever driver the handle is on. */
export async function executeRows<T = Row>(
  handle: QueryHandle,
  query: SQLWrapper | string,
): Promise<T[]> {
  return rowsOf<T>(await handle.execute(query));
}
