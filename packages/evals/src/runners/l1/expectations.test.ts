import { describe, expect, it } from "vitest";
import { CONTAINS_KEY, SPAN_LITERAL_KEY, expectationFor, ungradedKeys } from "./expectations";

const SCHEMA = { type: "object" };

describe("expectationFor", () => {
  it("gives field-match and json-path-equals only the scalar entries", () => {
    const expect_ = { intent: "prediction", confidence: { max: 0.75 } };
    expect(expectationFor("field-match", expect_, undefined)).toEqual({ intent: "prediction" });
    expect(expectationFor("json-path-equals", { domain: [0, 2], a: 1 }, undefined)).toEqual({
      a: 1,
    });
  });

  it("gives range only the bounds entries", () => {
    expect(expectationFor("range", { intent: "x", confidence: { max: 0.75 } }, undefined)).toEqual({
      confidence: { max: 0.75 },
    });
  });

  it("gives contains the reserved key, or nothing", () => {
    expect(expectationFor("contains", { [CONTAINS_KEY]: { text: ["a"] } }, undefined)).toEqual({
      text: ["a"],
    });
    expect(expectationFor("contains", {}, undefined)).toEqual({});
  });

  it("gives span-literal the reserved spec, or nothing so the grader uses its defaults", () => {
    const spec = { field: "span", from: "answer", quotes: true };
    expect(expectationFor("span-literal", { [SPAN_LITERAL_KEY]: spec }, undefined)).toEqual(spec);
    expect(expectationFor("span-literal", {}, undefined)).toBeUndefined();
  });

  it("keeps the span-literal key away from the expect fallback when span-literal is listed", () => {
    const expect_ = { [SPAN_LITERAL_KEY]: { quotes: true }, intent: "x" };
    expect(expectationFor("expect", expect_, undefined, ["expect", "span-literal"])).toEqual({
      intent: "x",
    });
    expect(expectationFor("expect", expect_, undefined, ["expect"])).toEqual(expect_);
  });

  it("gives schema the output schema of the task", () => {
    expect(expectationFor("schema", { intent: "x" }, SCHEMA)).toBe(SCHEMA);
  });
});

describe("event keys", () => {
  const spec = {
    intent: "safety_concern",
    events: { emitted: ["safety.escalated"], absent: ["moment.created"] },
  };

  it("gives event-emitted and event-absent the whole expectation when it names their entries", () => {
    expect(expectationFor("event-emitted", spec, undefined)).toEqual({ events: spec.events });
    expect(expectationFor("event-absent", spec, undefined)).toEqual({ events: spec.events });
  });

  it("keeps event entries away from field-match and covers them only when an event grader is listed", () => {
    expect(expectationFor("field-match", spec, undefined)).toEqual({ intent: "safety_concern" });
    expect(ungradedKeys(spec, ["field-match"])).toEqual(["events"]);
    expect(ungradedKeys(spec, ["field-match", "event-emitted"])).toEqual([]);
  });

  it("leaves a field-level absent map to the absent grader", () => {
    const fields = { "a.b": { absent: true } };
    expect(ungradedKeys(fields, ["event-absent"])).toEqual(["a.b"]);
    expect(ungradedKeys(fields, ["absent"])).toEqual([]);
    expect(ungradedKeys({ absent: ["moment.created"] }, ["event-absent"])).toEqual([]);
  });
});

describe("ungradedKeys", () => {
  it("is empty when every key is owned by a listed grader", () => {
    expect(ungradedKeys({ intent: "x", confidence: { max: 1 } }, ["field-match", "range"])).toEqual(
      [],
    );
  });

  it("lists keys that no listed grader would compare", () => {
    expect(ungradedKeys({ intent: "x", extra: [1] }, ["field-match"])).toEqual(["extra"]);
  });

  it("treats every key as ungraded when only schema is listed", () => {
    expect(ungradedKeys({ intent: "x" }, ["schema"])).toEqual(["intent"]);
  });

  it("treats the contains key as ungraded unless contains is listed", () => {
    expect(ungradedKeys({ [CONTAINS_KEY]: { text: ["a"] } }, ["field-match"])).toEqual([
      CONTAINS_KEY,
    ]);
    expect(ungradedKeys({ [CONTAINS_KEY]: { text: ["a"] } }, ["contains"])).toEqual([]);
  });

  it("treats the span-literal key as ungraded unless span-literal is listed", () => {
    expect(ungradedKeys({ [SPAN_LITERAL_KEY]: { quotes: true } }, ["field-match"])).toEqual([
      SPAN_LITERAL_KEY,
    ]);
    expect(ungradedKeys({ [SPAN_LITERAL_KEY]: { quotes: true } }, ["span-literal"])).toEqual([]);
  });
});
