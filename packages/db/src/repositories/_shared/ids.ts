import { isUlid } from "./ulid";

// Id kinds used by keyset cursors. uuid: threads, moments, review items. ulid: events, notebook entries, review answers.
export type IdKind = "uuid" | "ulid";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function assertUuid(value: string, field = "id"): string {
  if (!isUuid(value)) {
    throw new RangeError(`${field} must be a uuid`);
  }
  return value;
}

export function isIdOfKind(kind: IdKind, value: string): boolean {
  return kind === "uuid" ? isUuid(value) : isUlid(value);
}

// SQL type that a cursor id is cast to in a row comparison. Closed union, so it is safe as raw SQL.
export function idSqlType(kind: IdKind): "uuid" | "text" {
  return kind === "uuid" ? "uuid" : "text";
}
