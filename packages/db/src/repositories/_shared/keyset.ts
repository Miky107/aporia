import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { type IdKind, idSqlType, isIdOfKind } from "./ids";
import { LIMITS } from "./validation";

// A position in a keyset order: the sort timestamp and the id that breaks ties. The timestamp is kept as the text
// Postgres renders for timestamptz (microsecond precision). A JS Date would round it to milliseconds, and a cursor
// built from the rounded value would skip rows that share the millisecond with the last row of a page.
export interface KeysetPosition {
  readonly at: string;
  readonly id: string;
}

// A fetched row plus its sort timestamp, read as text in the same query (`<column>::text`).
export interface Keyed<T> {
  readonly row: T;
  readonly at: string;
}

const TIMESTAMP_TEXT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2}){0,2}$/;

export function assertPageLimit(limit: number): number {
  if (!Number.isInteger(limit) || limit < 1 || limit > LIMITS.listPage) {
    throw new RangeError(`limit must be an integer from 1 to ${String(LIMITS.listPage)}`);
  }
  return limit;
}

export function encodeCursor(position: KeysetPosition): string {
  return Buffer.from(JSON.stringify({ at: position.at, id: position.id }), "utf8").toString(
    "base64url",
  );
}

function invalidCursor(): RangeError {
  return new RangeError("invalid pagination cursor");
}

function parseCursorPayload(cursor: string): unknown {
  try {
    return JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
}

export function decodeCursor(cursor: string, idKind: IdKind): KeysetPosition {
  const payload = parseCursorPayload(cursor);
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw invalidCursor();
  }
  const { at, id } = payload as Record<string, unknown>;
  if (typeof at !== "string" || !TIMESTAMP_TEXT.test(at)) {
    throw invalidCursor();
  }
  if (typeof id !== "string" || !isIdOfKind(idKind, id)) {
    throw invalidCursor();
  }
  return { at, id };
}

// Absent cursor means the first page.
export function readCursor(
  cursor: string | null | undefined,
  idKind: IdKind,
): KeysetPosition | null {
  return cursor === undefined || cursor === null ? null : decodeCursor(cursor, idKind);
}

export interface KeysetOrder {
  readonly at: AnyPgColumn;
  readonly id: AnyPgColumn;
  readonly idKind: IdKind;
}

// Predicate for the rows strictly after `position` in an (at, id) order. "asc" selects later rows, "desc" earlier.
export function keysetAfter(
  order: KeysetOrder,
  position: KeysetPosition,
  direction: "asc" | "desc",
): SQL {
  const cursorAt = sql`${position.at}::timestamptz`;
  const cursorId = sql`${position.id}::${sql.raw(idSqlType(order.idKind))}`;
  return direction === "asc"
    ? sql`(${order.at}, ${order.id}) > (${cursorAt}, ${cursorId})`
    : sql`(${order.at}, ${order.id}) < (${cursorAt}, ${cursorId})`;
}

// Callers fetch limit + 1 rows. The extra row only proves that another page exists and is not returned.
export function takePage<T extends { readonly id: string }>(
  fetched: readonly Keyed<T>[],
  limit: number,
): { readonly kept: readonly Keyed<T>[]; readonly nextCursor: string | null } {
  const kept = fetched.slice(0, limit);
  const last = kept[kept.length - 1];
  if (fetched.length <= limit || last === undefined) {
    return { kept, nextCursor: null };
  }
  return { kept, nextCursor: encodeCursor({ at: last.at, id: last.row.id }) };
}
