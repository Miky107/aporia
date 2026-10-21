import { describe, expect, it } from "vitest";
import { DomainError } from "./errors.js";
import {
  decodeCursor,
  encodeCursor,
  pageNewestFirst,
  pageOldestFirst,
  pageRequestOf,
  type KeysetPosition,
} from "./cursor.js";

const POSITION = {
  createdAt: new Date("2026-10-20T09:00:00.000Z"),
  id: "01HZX0000000000000000000AB",
};

describe("keyset cursor", () => {
  it("round-trips a position", () => {
    const cursor = encodeCursor(POSITION);
    expect(decodeCursor(cursor)).toEqual(POSITION);
  });

  it("encodes as base64url without padding or separators that need escaping", () => {
    expect(encodeCursor(POSITION)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("rejects text without the separator", () => {
    const cursor = Buffer.from("no-separator", "utf8").toString("base64url");
    expect(() => decodeCursor(cursor)).toThrow(DomainError);
  });

  it("rejects a date that does not parse", () => {
    const cursor = Buffer.from("not-a-date|01HZX", "utf8").toString("base64url");
    expect(() => decodeCursor(cursor)).toThrow(/malformed/);
  });

  it("rejects an empty id", () => {
    const cursor = Buffer.from(`${POSITION.createdAt.toISOString()}|`, "utf8").toString(
      "base64url",
    );
    expect(() => decodeCursor(cursor)).toThrow(/malformed/);
  });

  it("rejects a cursor that does not re-encode to the same text", () => {
    const text = `${POSITION.createdAt.toISOString().replace("Z", "+00:00")}|${POSITION.id}`;
    const cursor = Buffer.from(text, "utf8").toString("base64url");
    expect(() => decodeCursor(cursor)).toThrow(/malformed/);
  });

  it("reports the invalid kind", () => {
    try {
      decodeCursor("%%%");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).kind).toBe("invalid");
    }
  });
});

const T0 = new Date("2026-10-20T09:00:00.000Z");
const T1 = new Date("2026-10-20T09:01:00.000Z");
const ROWS: readonly KeysetPosition[] = [
  { createdAt: T0, id: "b" },
  { createdAt: T1, id: "a" },
  { createdAt: T1, id: "c" },
  { createdAt: T0, id: "a" },
];

function idsOf(page: { readonly items: readonly KeysetPosition[] }): string[] {
  return page.items.map((item) => `${item.createdAt.toISOString().slice(14, 16)}${item.id}`);
}

function walk(
  page: (
    items: readonly KeysetPosition[],
    request: { limit: number; cursor: string | null },
  ) => {
    readonly items: readonly KeysetPosition[];
    readonly nextCursor: string | null;
  },
  limit: number,
): string[] {
  const seen: string[] = [];
  let cursor: string | null = null;
  for (;;) {
    const result = page(ROWS, { limit, cursor });
    seen.push(...idsOf(result));
    if (result.nextCursor === null) return seen;
    cursor = result.nextCursor;
  }
}

describe("pageNewestFirst", () => {
  it("orders by createdAt then id, newest and largest id first", () => {
    expect(idsOf(pageNewestFirst(ROWS, { limit: 10, cursor: null }))).toEqual([
      "01c",
      "01a",
      "00b",
      "00a",
    ]);
  });

  it("returns a cursor only while more items remain", () => {
    const first = pageNewestFirst(ROWS, { limit: 2, cursor: null });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    expect(pageNewestFirst(ROWS, { limit: 4, cursor: null }).nextCursor).toBeNull();
  });

  it("walks every item exactly once across pages, including ties on createdAt", () => {
    expect(walk(pageNewestFirst, 1)).toEqual(["01c", "01a", "00b", "00a"]);
    expect(walk(pageNewestFirst, 3)).toEqual(["01c", "01a", "00b", "00a"]);
  });

  it("rejects a malformed cursor", () => {
    expect(() => pageNewestFirst(ROWS, { limit: 2, cursor: "%%%" })).toThrow(DomainError);
  });
});

describe("pageOldestFirst", () => {
  it("orders by createdAt then id, oldest and smallest id first", () => {
    expect(idsOf(pageOldestFirst(ROWS, { limit: 10, cursor: null }))).toEqual([
      "00a",
      "00b",
      "01a",
      "01c",
    ]);
  });

  it("walks every item exactly once across pages, including ties on createdAt", () => {
    expect(walk(pageOldestFirst, 1)).toEqual(["00a", "00b", "01a", "01c"]);
    expect(walk(pageOldestFirst, 3)).toEqual(["00a", "00b", "01a", "01c"]);
  });

  it("resumes after the cursor position even when new rows appear before it", () => {
    const first = pageOldestFirst(ROWS, { limit: 2, cursor: null });
    const older: KeysetPosition = { createdAt: new Date("2026-10-20T08:00:00.000Z"), id: "z" };
    const next = pageOldestFirst([older, ...ROWS], { limit: 10, cursor: first.nextCursor });
    expect(idsOf(next)).toEqual(["01a", "01c"]);
  });
});

describe("page request options", () => {
  it("uses the default limit and no cursor when options are empty", () => {
    expect(pageRequestOf({}, 50, 200)).toEqual({ limit: 50, cursor: null });
  });

  it("keeps a limit and a cursor within the bounds", () => {
    expect(pageRequestOf({ limit: 1, cursor: "abc" }, 50, 200)).toEqual({
      limit: 1,
      cursor: "abc",
    });
    expect(pageRequestOf({ limit: 200 }, 50, 200)).toEqual({ limit: 200, cursor: null });
  });

  it("rejects a limit below 1, above the maximum, or not an integer as invalid", () => {
    for (const limit of [0, -1, 201, 2.5, Number.NaN]) {
      expect(() => pageRequestOf({ limit }, 50, 200)).toThrow(DomainError);
      expect(() => pageRequestOf({ limit }, 50, 200)).toThrow(
        /limit must be an integer from 1 to 200/,
      );
    }
  });
});
