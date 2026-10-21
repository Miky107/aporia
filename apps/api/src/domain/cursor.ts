import { invalid } from "./errors.js";

/** The sort position a keyset page ends on: the newest-first key is (createdAt, id). */
export interface KeysetPosition {
  readonly createdAt: Date;
  readonly id: string;
}

/** One keyset page. nextCursor is null on the last page. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

/** A page request. The cursor is the opaque nextCursor of the previous page, or null for the first page. */
export interface PageRequest {
  readonly limit: number;
  readonly cursor: string | null;
}

/** The raw page query as the route receives it: both fields optional. */
export interface PageOptions {
  readonly limit?: number | undefined;
  readonly cursor?: string | null | undefined;
}

/** Validates a page size (an integer from 1 to `maxLimit`; a missing one takes `defaultLimit`) and builds the request. */
export function pageRequestOf(
  options: PageOptions,
  defaultLimit: number,
  maxLimit: number,
): PageRequest {
  const limit = options.limit ?? defaultLimit;
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    throw invalid(`limit must be an integer from 1 to ${String(maxLimit)}`);
  }
  return { limit, cursor: options.cursor ?? null };
}

/**
 * One keyset page of items ordered newest first by (createdAt, id). The cursor is the position of the last item of the
 * previous page, so items written between two requests shift nothing already read.
 */
export function pageNewestFirst<T extends KeysetPosition>(
  items: readonly T[],
  request: PageRequest,
): Page<T> {
  return pageInOrder(items, request, compareNewestFirst);
}

/** One keyset page ordered oldest first by (createdAt, id). Used where the reading order is the thread's order. */
export function pageOldestFirst<T extends KeysetPosition>(
  items: readonly T[],
  request: PageRequest,
): Page<T> {
  return pageInOrder(items, request, (a, b) => compareNewestFirst(b, a));
}

/** Sorts by `order`, keeps the items after the cursor, and cuts the page. `order(item, cursor) > 0` means "after". */
function pageInOrder<T extends KeysetPosition>(
  items: readonly T[],
  request: PageRequest,
  order: (a: KeysetPosition, b: KeysetPosition) => number,
): Page<T> {
  const after = request.cursor === null ? null : decodeCursor(request.cursor);
  const ordered = [...items].sort(order);
  const eligible = after === null ? ordered : ordered.filter((item) => order(item, after) > 0);
  const page = eligible.slice(0, request.limit);
  const last = page.at(-1);
  const more = eligible.length > page.length;
  return { items: page, nextCursor: more && last !== undefined ? encodeCursor(last) : null };
}

function compareNewestFirst(a: KeysetPosition, b: KeysetPosition): number {
  const byTime = b.createdAt.getTime() - a.createdAt.getTime();
  if (byTime !== 0) {
    return byTime;
  }
  return compareIds(b.id, a.id);
}

function compareIds(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** Encodes a position as an opaque cursor: base64url of "createdAt|id". */
export function encodeCursor(position: KeysetPosition): string {
  return Buffer.from(`${position.createdAt.toISOString()}|${position.id}`, "utf8").toString(
    "base64url",
  );
}

/**
 * Decodes a cursor produced by encodeCursor. Anything else, including a cursor that does not re-encode to the same
 * text, is rejected as invalid input.
 */
export function decodeCursor(cursor: string): KeysetPosition {
  const text = Buffer.from(cursor, "base64url").toString("utf8");
  const separator = text.indexOf("|");
  if (separator < 0) {
    throw invalid("cursor is malformed");
  }
  const createdAt = new Date(text.slice(0, separator));
  const id = text.slice(separator + 1);
  if (Number.isNaN(createdAt.getTime()) || id.length === 0) {
    throw invalid("cursor is malformed");
  }
  const position = { createdAt, id };
  if (encodeCursor(position) !== cursor) {
    throw invalid("cursor is malformed");
  }
  return position;
}

const UUID_TEXT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * The position a list over uuid ids continues after (exports, erasures); null on the first page. A cursor naming any
 * other id is malformed, so it never reaches the database as a uuid comparison.
 */
export function uuidPositionOf(cursor: string | null): KeysetPosition | null {
  if (cursor === null) return null;
  const position = decodeCursor(cursor);
  if (!UUID_TEXT.test(position.id)) throw invalid("cursor is malformed");
  return position;
}

/**
 * The rows after `after` in newest-first order, at most `limit` of them, for stores that hold their rows in memory.
 * `positionOf` reads each row's (createdAt, id).
 */
export function rowsAfterNewestFirst<T>(
  rows: readonly T[],
  after: KeysetPosition | null,
  limit: number,
  positionOf: (row: T) => KeysetPosition,
): T[] {
  const ordered = [...rows].sort((a, b) => compareNewestFirst(positionOf(a), positionOf(b)));
  const eligible =
    after === null
      ? ordered
      : ordered.filter((row) => compareNewestFirst(positionOf(row), after) > 0);
  return eligible.slice(0, limit);
}

/**
 * Cuts one page from `limit + 1` rows fetched in keyset order: the extra row only tells whether another page exists.
 * The cursor is the position of the last row kept.
 */
export function cutPage<T>(
  fetched: readonly T[],
  limit: number,
  positionOf: (row: T) => KeysetPosition,
): Page<T> {
  const items = fetched.slice(0, limit);
  const last = items.at(-1);
  const nextCursor =
    fetched.length > limit && last !== undefined ? encodeCursor(positionOf(last)) : null;
  return { items, nextCursor };
}
