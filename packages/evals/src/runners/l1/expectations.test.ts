import { describe, expect, it } from "vitest";
import { CONTAINS_KEY, expectationFor, ungradedKeys } from "./expectations";

const SCHEMA = { type: "object" };

describe("expectationFor", () => {
  it("gives field-match and json-path-equals only the scalar entries", () => {
    const expect_ = { intent: "prediction", confidence: { max: 0.75 } };
    expect(expectationFor("field-match", expect_, undefined)).toEqual({ intent: "prediction" });
    expect(expectationFor("json-path-equals", { domain: [0, 2], a: 1 }, undefined)).toEqual({ a: 1 });
  });

  it("gives range only the bounds entries", () => {
    expect(expectationFor("range", { intent: "x", confidence: { max: 0.75 } }, undefined)).toEqual({
      confidence: { max: 0.75 },
    });
  });

  it("gives contains the reserved key, or nothing", () => {
    expect(expectationFor("contains", { [CONTAINS_KEY]: { text: ["a"] } }, undefined)).toEqual({ text: ["a"] });
    expect(expectationFor("contains", {}, undefined)).toEqual({});
  });

  it("gives schema the output schema of the task", () => {
    expect(expectationFor("schema", { intent: "x" }, SCHEMA)).toBe(SCHEMA);
  });
});

describe("ungradedKeys", () => {
  it("is empty when every key is owned by a listed grader", () => {
    expect(ungradedKeys({ intent: "x", confidence: { max: 1 } }, ["field-match", "range"])).toEqual([]);
  });

  it("lists keys that no listed grader would compare", () => {
    expect(ungradedKeys({ intent: "x", extra: [1] }, ["field-match"])).toEqual(["extra"]);
  });

  it("treats every key as ungraded when only schema is listed", () => {
    expect(ungradedKeys({ intent: "x" }, ["schema"])).toEqual(["intent"]);
  });

  it("treats the contains key as ungraded unless contains is listed", () => {
    expect(ungradedKeys({ [CONTAINS_KEY]: { text: ["a"] } }, ["field-match"])).toEqual([CONTAINS_KEY]);
    expect(ungradedKeys({ [CONTAINS_KEY]: { text: ["a"] } }, ["contains"])).toEqual([]);
  });
});
