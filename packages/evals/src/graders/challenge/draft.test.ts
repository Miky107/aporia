import { describe, expect, it } from "vitest";
import { gradeChallengeDraft } from "./draft";

const input = {
  lang: "en",
  mode: "learn",
  frame: "problem",
  kind: "solve",
  level: 2,
  support: "independent",
  conceptLabel: "Riemann sums",
  original: {
    title: "Area under x squared from 0 to 1",
    learnerWords: ["more rectangles, so it gets closer"],
  },
  previous: [],
  repair: null,
};

const draft = {
  frame: "problem",
  kind: "solve",
  level: 2,
  problem:
    "A tank fills at a rate that grows over the first 4 minutes: 1, 3, 5 and 7 litres per minute in each minute. Estimate how much water entered, and say whether your estimate is above or below the true amount.",
  setting: "filling a water tank",
  lookFor: ["adds rate times one minute for each minute"],
  check: { kind: "numeric", values: ["1 + 3 + 5 + 7"], tolerance: null, criteria: [0] },
  answer: {
    claim: {
      id: "k1",
      text: "Litres by left sums",
      kind: "computation",
      grounding: { mode: "computed", expr: "1 + 3 + 5 + 7" },
    },
    unit: "L",
  },
};

const grade = (actual: unknown, caseInput: unknown = input) =>
  gradeChallengeDraft(undefined, actual, { input: caseInput as Record<string, unknown> });

describe("gradeChallengeDraft", () => {
  it("passes a new problem framed for the mode at the requested level", () => {
    expect(grade(draft).pass).toBe(true);
  });

  it("fails a problem that states its computed result", () => {
    const result = grade({ ...draft, problem: `${draft.problem} The total is 16 litres.` });
    expect(result.ruleIds).toContain("leak.value");
  });

  it("fails a problem that reuses the worked example", () => {
    const result = grade({
      ...draft,
      problem: "Find the area under x squared from 0 to 1 with more rectangles, so it gets closer.",
    });
    expect(result.ruleIds).toContain("novelty.overlap");
  });

  it("fails a frame the thread mode does not call for, and a level that was not asked", () => {
    const result = grade({ ...draft, frame: "test_design", level: 4 });
    expect(result.ruleIds).toEqual(
      expect.arrayContaining(["echo.frame", "frame.mode", "level.range"]),
    );
    expect(grade(draft, { ...input, mode: "debug", frame: "fault_diagnosis" }).ruleIds).toContain(
      "frame.mode",
    );
  });
});

describe("gradeChallengeDraft, the answer key and the retry", () => {
  it("fails a key that is not a key: a criterion that does not exist, an expression the engine cannot read", () => {
    expect(grade({ ...draft, check: { ...draft.check, criteria: [3] } }).ruleIds).toContain(
      "check.criteria",
    );
    expect(
      grade({ ...draft, check: { ...draft.check, values: ["sum of the rates"] } }).ruleIds,
    ).toContain("check.parse");
    expect(
      grade({ ...draft, check: { ...draft.check, values: ["1 + 3 + 5 + 8"] } }).ruleIds,
    ).toContain("check.answer");
  });

  it("passes a problem with no checkable result and an empty key", () => {
    const design = {
      ...draft,
      answer: null,
      check: { kind: "none", values: [], tolerance: null, criteria: [] },
    };
    expect(grade(design).pass).toBe(true);
  });

  it("on a retry, fails the rejected problem again and passes one that changes it", () => {
    const rejected = `${draft.problem.slice(0, 120)} once more`;
    const retry = { ...input, repair: { problem: draft.problem, reasons: ["novelty.overlap"] } };
    expect(grade({ ...draft, problem: draft.problem }, retry).ruleIds).toContain("novelty.overlap");
    expect(grade({ ...draft, problem: rejected }, retry).ruleIds).toContain("novelty.overlap");
    const changed =
      "A bakery packs 6 loaves per tray on Monday, then 9, 12 and 15 per tray on the next three days. Estimate the loaves baked.";
    const fresh = grade(
      {
        ...draft,
        problem: changed,
        check: { kind: "numeric", values: ["6+9+12+15"], tolerance: null, criteria: [0] },
        answer: {
          ...draft.answer,
          claim: { ...draft.answer.claim, grounding: { mode: "computed", expr: "6+9+12+15" } },
        },
      },
      retry,
    );
    expect(fresh.pass).toBe(true);
  });

  it("rejects a malformed input or output", () => {
    expect(grade(draft, { lang: "en" }).pass).toBe(false);
    expect(grade({ problem: "x" }).ruleIds).toEqual(["draft.shape"]);
  });
});
