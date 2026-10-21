import { PgDialect, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { isIdOfKind, isUuid } from "./ids";
import {
  assertPageLimit,
  decodeCursor,
  encodeCursor,
  keysetAfter,
  readCursor,
  takePage,
  type KeysetPosition,
} from "./keyset";

const THREAD_ID = "0195f3a2-7b1c-7d4e-8a90-1c2d3e4f5a6b";
const EVENT_ID = "01J5Z8Y6Q0W3E4R5T6Y7A8B9C0";
const AT = "2026-10-20 12:00:00.123456+00";

const rows = pgTable("keyset_rows", {
  id: uuid("id").primaryKey(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  label: text("label"),
});

describe("assertPageLimit", () => {
  it("accepts integers from 1 to the list cap", () => {
    expect(assertPageLimit(1)).toBe(1);
    expect(assertPageLimit(200)).toBe(200);
  });

  it("rejects zero, overflow and non-integers", () => {
    expect(() => assertPageLimit(0)).toThrow(RangeError);
    expect(() => assertPageLimit(201)).toThrow(RangeError);
    expect(() => assertPageLimit(1.5)).toThrow(RangeError);
    expect(() => assertPageLimit(Number.NaN)).toThrow(RangeError);
  });
});

describe("keyset cursors", () => {
  it("round-trips a microsecond timestamp and a uuid id without precision loss", () => {
    const position: KeysetPosition = { at: AT, id: THREAD_ID };

    expect(decodeCursor(encodeCursor(position), "uuid")).toEqual(position);
  });

  it("round-trips a text ulid id", () => {
    const position: KeysetPosition = { at: "2026-10-20 12:00:00+00", id: EVENT_ID };

    expect(decodeCursor(encodeCursor(position), "ulid")).toEqual(position);
  });

  it("reads an absent cursor as the first page", () => {
    expect(readCursor(undefined, "uuid")).toBeNull();
    expect(readCursor(null, "uuid")).toBeNull();
  });

  it("rejects cursors that are not base64url JSON", () => {
    expect(() => decodeCursor("%%%not-base64", "uuid")).toThrow("invalid pagination cursor");
    expect(() => decodeCursor(Buffer.from("[1,2]").toString("base64url"), "uuid")).toThrow(
      RangeError,
    );
  });

  it("rejects a timestamp that is not Postgres timestamptz text", () => {
    const badAt = Buffer.from(JSON.stringify({ at: "yesterday", id: THREAD_ID })).toString(
      "base64url",
    );

    expect(() => decodeCursor(badAt, "uuid")).toThrow(RangeError);
  });

  it("rejects an id of the wrong kind", () => {
    const uuidAsUlid = encodeCursor({ at: AT, id: THREAD_ID });
    const ulidAsUuid = encodeCursor({ at: AT, id: EVENT_ID });

    expect(() => decodeCursor(uuidAsUlid, "ulid")).toThrow(RangeError);
    expect(() => decodeCursor(ulidAsUuid, "uuid")).toThrow(RangeError);
  });
});

describe("id helpers", () => {
  it("recognises uuids and checks ids against their kind", () => {
    expect(isUuid(THREAD_ID)).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isIdOfKind("uuid", THREAD_ID)).toBe(true);
    expect(isIdOfKind("ulid", EVENT_ID)).toBe(true);
    expect(isIdOfKind("ulid", THREAD_ID)).toBe(false);
  });
});

describe("keysetAfter", () => {
  const dialect = new PgDialect();
  const position: KeysetPosition = { at: AT, id: THREAD_ID };

  it("renders a descending row comparison with typed cursor parameters", () => {
    const query = dialect.sqlToQuery(
      keysetAfter({ at: rows.at, id: rows.id, idKind: "uuid" }, position, "desc"),
    );

    expect(query.sql).toContain(") < (");
    expect(query.sql).toContain("::timestamptz");
    expect(query.sql).toContain("::uuid");
    expect(query.params).toEqual([AT, THREAD_ID]);
  });

  it("renders an ascending comparison and casts text ids to text", () => {
    const query = dialect.sqlToQuery(
      keysetAfter({ at: rows.at, id: rows.id, idKind: "ulid" }, position, "asc"),
    );

    expect(query.sql).toContain(") > (");
    expect(query.sql).toContain("::text");
  });
});

describe("takePage", () => {
  const fetched = [
    { row: { id: THREAD_ID }, at: AT },
    { row: { id: EVENT_ID }, at: "2026-10-20 11:59:59.999999+00" },
    { row: { id: "0195f3a2-7b1c-7d4e-8a90-1c2d3e4f5a6c" }, at: "2026-10-20 11:59:59+00" },
  ];

  it("keeps limit rows and points the cursor at the last kept row", () => {
    const page = takePage(fetched, 2);

    expect(page.kept.map((entry) => entry.row.id)).toEqual([THREAD_ID, EVENT_ID]);
    expect(page.nextCursor).not.toBeNull();
    expect(decodeCursor(page.nextCursor ?? "", "ulid")).toEqual({
      at: "2026-10-20 11:59:59.999999+00",
      id: EVENT_ID,
    });
  });

  it("returns no cursor when the extra row is absent", () => {
    expect(takePage(fetched.slice(0, 2), 2).nextCursor).toBeNull();
    expect(takePage([], 5)).toEqual({ kept: [], nextCursor: null });
  });
});
