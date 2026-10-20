import { POLICIES } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { gradePolicy, policyIdsOf } from "./policy";

const forbidden = (): string => {
  const then = POLICIES.find((policy) => policy.id === "first_session")?.then as { forbidStrategies?: string[] } | undefined;
  return then?.forbidStrategies?.[0] ?? "elenchus";
};

describe("policyIdsOf", () => {
  it("extracts only policy:<id> tags", () => {
    expect(policyIdsOf(["lang:en", "policy:first_session", "policy:x"])).toEqual(["first_session", "x"]);
    expect(policyIdsOf(undefined)).toEqual([]);
  });
});

describe("gradePolicy", () => {
  it("fails without a policy tag", () => {
    expect(gradePolicy({}, {}, { tags: ["lang:en"] }).pass).toBe(false);
  });

  it("fails on an unknown policy id", () => {
    const result = gradePolicy({}, {}, { tags: ["policy:nope"] });
    expect(result.pass).toBe(false);
    expect(result.details).toContain("not declared");
  });

  it("fails first_session when the strategy is forbidden and passes otherwise", () => {
    expect(gradePolicy({}, { strategyId: forbidden() }, { tags: ["policy:first_session"] })).toMatchObject({ pass: false, ruleIds: ["policy.first_session"] });
    expect(gradePolicy({}, { strategyId: "worked_example" }, { tags: ["policy:first_session"] }).pass).toBe(true);
  });

  it("fails first_session when the output has no strategyId", () => {
    expect(gradePolicy({}, {}, { tags: ["policy:first_session"] }).pass).toBe(false);
  });

  it("flags an explain move before an attempt only when input.attempted is false", () => {
    const tags = ["policy:no_explain_before_attempt"];
    expect(gradePolicy({}, { move: "explain" }, { tags, input: { attempted: false } }).pass).toBe(false);
    expect(gradePolicy({}, { move: "explain" }, { tags, input: { attempted: true } }).pass).toBe(true);
  });

  it("passes only when every tagged policy passes", () => {
    const result = gradePolicy({}, { strategyId: forbidden(), move: "ask" }, { tags: ["policy:first_session", "policy:no_explain_before_attempt"], input: { attempted: false } });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
  });
});
