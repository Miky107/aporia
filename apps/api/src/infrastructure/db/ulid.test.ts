import { describe, expect, it } from "vitest";
import { createUlidGenerator } from "./ulid.js";

const fixed = (iso: string) => ({ now: () => new Date(iso) });

describe("ulid generator", () => {
  it("produces 26 Crockford base32 characters", () => {
    expect(createUlidGenerator(fixed("2026-10-19T10:00:00Z")).next()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it("is strictly increasing inside the same millisecond", () => {
    const generator = createUlidGenerator(fixed("2026-10-19T10:00:00Z"));
    const ids = Array.from({ length: 200 }, () => generator.next());
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(200);
  });

  it("sorts by time across milliseconds and survives a clock that steps back", () => {
    let time = Date.parse("2026-10-19T10:00:00Z");
    const generator = createUlidGenerator({ now: () => new Date(time) });
    const first = generator.next();
    time += 5;
    const second = generator.next();
    time -= 60_000;
    const third = generator.next();
    expect([first, second, third]).toEqual([first, second, third].sort());
  });

  it("encodes the timestamp in the first ten characters", () => {
    const early = createUlidGenerator(fixed("2020-01-01T00:00:00Z")).next();
    const late = createUlidGenerator(fixed("2030-01-01T00:00:00Z")).next();
    expect(early.slice(0, 10) < late.slice(0, 10)).toBe(true);
  });
});
