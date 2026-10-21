import type { ChallengeDraft } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { answerKeyOf, keyProblems, resolveKey } from "./answer-key.js";

type Check = ChallengeDraft["check"];
const vectorCheck: Check = {
  kind: "vector",
  values: ["2*3+3*4+1*2", "4*3+0*4+5*2"],
  tolerance: null,
  criteria: [0],
};
const none: Check = { kind: "none", values: [], tolerance: null, criteria: [] };
const MATRIX =
  "A shop has two branches. Sales of three items per branch are [[2,3,1],[4,0,5]] and the price of each item is [3,4,2]. Write the vector of revenue per branch.";

describe("resolveKey", () => {
  it("evaluates every key expression with the engine, in order", () => {
    expect(resolveKey(vectorCheck, 2)).toEqual({
      ok: true,
      key: { kind: "vector", values: [20, 22], tolerance: 0, criteria: [0] },
    });
  });
  it("accepts none as a valid draft with no key", () => {
    expect(resolveKey(none, 2)).toEqual({ ok: true, key: null });
  });
  it("rejects a key with no criteria, a criterion that does not exist, or a shape that does not fit its kind", () => {
    expect(resolveKey({ ...vectorCheck, criteria: [] }, 2)).toEqual({
      ok: false,
      reason: "check.criteria",
    });
    expect(resolveKey({ ...vectorCheck, criteria: [2] }, 2)).toEqual({
      ok: false,
      reason: "check.criteria",
    });
    expect(resolveKey({ ...vectorCheck, values: ["1+1"] }, 2)).toEqual({
      ok: false,
      reason: "check.shape",
    });
    expect(
      resolveKey({ kind: "numeric", values: ["1+1", "2+2"], tolerance: null, criteria: [0] }, 2),
    ).toEqual({ ok: false, reason: "check.shape" });
    expect(resolveKey({ kind: "exact", values: [], tolerance: null, criteria: [0] }, 2)).toEqual({
      ok: false,
      reason: "check.shape",
    });
  });
  it("rejects expressions the engine cannot read or evaluate", () => {
    expect(
      resolveKey({ kind: "numeric", values: ["3 +"], tolerance: null, criteria: [0] }, 2),
    ).toEqual({ ok: false, reason: "check.parse" });
    expect(
      resolveKey({ kind: "numeric", values: ["1 / 0"], tolerance: null, criteria: [0] }, 2),
    ).toEqual({ ok: false, reason: "check.evaluate" });
  });
  it("keeps the tolerance of a rounded result and the forms of an exact one", () => {
    expect(
      resolveKey({ kind: "numeric", values: ["100 / 3"], tolerance: 0.01, criteria: [0] }, 1),
    ).toMatchObject({ ok: true, key: { tolerance: 0.01 } });
    expect(
      resolveKey(
        { kind: "exact", values: [" O(n) ", "lineal"], tolerance: null, criteria: [0] },
        1,
      ),
    ).toEqual({
      ok: true,
      key: { kind: "exact", accept: ["O(n)", "lineal"], criteria: [0] },
    });
  });
});

describe("answerKeyOf", () => {
  const answer = {
    claim: {
      id: "k1",
      kind: "computation" as const,
      text: "x",
      grounding: { mode: "computed" as const, expr: "36 / 2.25" },
    },
    unit: null,
  };
  it("prefers the draft's own key", () => {
    expect(answerKeyOf({ check: vectorCheck, answer: null, lookFor: ["a", "b"] })).toMatchObject({
      kind: "vector",
      values: [20, 22],
    });
  });
  it("falls back to the engine-computed answer, with no criteria settled by it", () => {
    expect(answerKeyOf({ check: none, answer, lookFor: ["a"] })).toEqual({
      kind: "numeric",
      values: [16],
      tolerance: 0,
      criteria: [],
    });
  });
  it("is null when nothing can be checked", () => {
    expect(answerKeyOf({ check: none, answer: null, lookFor: ["a"] })).toBeNull();
  });
});

describe("keyProblems", () => {
  it("passes a vector key whose values are not written in the problem", () => {
    expect(
      keyProblems({ check: vectorCheck, answer: null, lookFor: ["a", "b"], problem: MATRIX }),
    ).toEqual([]);
  });
  it("flags a key whose every value is written in the problem", () => {
    expect(
      keyProblems({
        check: vectorCheck,
        answer: null,
        lookFor: ["a", "b"],
        problem: `${MATRIX} The result is (20, 22).`,
      }),
    ).toEqual(["leak.value"]);
  });
  it("flags an exact form written in the problem", () => {
    const check: Check = { kind: "exact", values: ["quicksort"], tolerance: null, criteria: [0] };
    expect(
      keyProblems({
        check,
        answer: null,
        lookFor: ["a"],
        problem: "Which algorithm, quicksort or mergesort, is faster?",
      }),
    ).toEqual(["leak.value"]);
    expect(
      keyProblems({
        check,
        answer: null,
        lookFor: ["a"],
        problem: "Name the sorting algorithm that picks a pivot.",
      }),
    ).toEqual([]);
  });
  it("flags a key that disagrees with the answer claim", () => {
    const answer = {
      claim: {
        id: "k1",
        kind: "computation" as const,
        text: "x",
        grounding: { mode: "computed" as const, expr: "36 / 2.25" },
      },
      unit: null,
    };
    const check: Check = { kind: "numeric", values: ["36 / 2"], tolerance: null, criteria: [0] };
    expect(
      keyProblems({
        check,
        answer,
        lookFor: ["a"],
        problem: "A cyclist rides 36 km in 2.25 h. How fast?",
      }),
    ).toEqual(["check.answer"]);
  });
});
