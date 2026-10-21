import { describe, expect, it } from "vitest";
import { gradeChallengeResult } from "./result";

const PROBLEM =
  "A store sells to two branches. Sales are the matrix [[2,3,1],[4,0,5]] and the prices the vector [3,4,2]. Write the vector of totals per branch.";
const RIGHT =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=22. Resultado (20, 22)";
const KEY = {
  kind: "vector",
  values: ["2*3+3*4+1*2", "4*3+0*4+5*2"],
  tolerance: null,
  criteria: [0, 1],
};
const input = {
  lang: "es",
  frame: "problem",
  problem: PROBLEM,
  lookFor: ["computes each total as a sum of products", "writes one total per branch as a vector"],
  resultCheck: "matches",
  workShown: true,
  answer: RIGHT,
};
const oracle = { check: KEY, result: "matches", workShown: true };

const grade = (
  caseInput: Record<string, unknown> = input,
  caseOracle: Record<string, unknown> = oracle,
) => gradeChallengeResult(undefined, undefined, { input: caseInput, oracle: caseOracle });

describe("gradeChallengeResult", () => {
  it("passes when the checker, the author and the input agree: the live probe reads as a match", () => {
    expect(grade().pass).toBe(true);
  });

  it("reads a wrong total as a difference, and no result at all as not found", () => {
    const wrong = RIGHT.replace("=22", "=21").replace("22)", "21)");
    expect(
      grade({ ...input, answer: wrong, resultCheck: "differs" }, { ...oracle, result: "differs" })
        .pass,
    ).toBe(true);
    const none = "Multipliqué cada fila por el vector de precios";
    expect(
      grade(
        { ...input, answer: none, resultCheck: "not_found", workShown: false },
        { ...oracle, result: "not_found", workShown: false },
      ).pass,
    ).toBe(true);
  });

  it("reads a problem with no key as not checked", () => {
    const design = {
      check: { kind: "none", values: [], tolerance: null, criteria: [] },
      result: "not_checked",
    };
    expect(grade({ ...input, resultCheck: "not_checked" }, design).pass).toBe(true);
  });

  it("fails an input that does not carry the check the code makes", () => {
    expect(grade({ ...input, resultCheck: "differs" }).ruleIds).toEqual(["result.input"]);
    expect(grade({ ...input, workShown: false }).ruleIds).toEqual(["result.work_input"]);
  });

  it("fails a checker that disagrees with the author", () => {
    expect(grade(input, { ...oracle, result: "differs" }).ruleIds).toContain("result.checker");
    expect(grade({ ...input, answer: "(20, 22)" }).ruleIds).toContain("result.work_shown");
  });

  it("rejects an oracle or input it cannot grade with", () => {
    expect(grade(input, { check: KEY }).pass).toBe(false);
    expect(grade(input, { ...oracle, check: { kind: "vector" } }).ruleIds).toEqual([
      expect.stringContaining("oracle.check"),
    ]);
    expect(grade({ lang: "es" }).pass).toBe(false);
  });
});
