import { describe, expect, it } from "vitest";
import { isAbsentEntry, isEmittedEntry, parseEventsSpec } from "./spec";

describe("event ownership", () => {
  it("assigns events.emitted to event-emitted and events.absent / absent lists to event-absent", () => {
    expect(isEmittedEntry("events", { emitted: ["a"] })).toBe(true);
    expect(isEmittedEntry("events", { absent: ["a"] })).toBe(false);
    expect(isAbsentEntry("events", { absent: ["a"] })).toBe(true);
    expect(isAbsentEntry("absent", ["a"])).toBe(true);
  });

  it("leaves the field-level absent map to the absent grader", () => {
    expect(isAbsentEntry("absent", { "a.b": { absent: true } })).toBe(false);
    expect(isEmittedEntry("absent", ["a"])).toBe(false);
  });

  it("merges both absent spellings and rejects wrong shapes", () => {
    expect(parseEventsSpec({ events: { emitted: ["x"], absent: ["y"] }, absent: ["z"] })).toEqual({ emitted: ["x"], absent: ["y", "z"] });
    expect(parseEventsSpec({ events: "nope" })).toBeUndefined();
  });
});
