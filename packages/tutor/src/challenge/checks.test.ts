import type { ChallengeDraft, ChallengeWriteInput } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { draftProblems, frameForMode, groundedValue, leaksValue, sameValue } from "./checks.js";
import { challengeMoves } from "./moves.js";
import { noveltyProblems, pairOverlap } from "./novelty.js";

const input: ChallengeWriteInput = {
  lang: "en",
  mode: "practice",
  frame: "problem",
  kind: "solve",
  level: 2,
  support: "independent",
  conceptLabel: "Average speed",
  original: {
    title: "A train covers 120 km in 1.5 hours",
    learnerWords: ["I divided the distance by the time"],
  },
  previous: [],
  repair: null,
};

const draft = (over: Partial<ChallengeDraft> = {}): ChallengeDraft => ({
  frame: "problem",
  kind: "solve",
  level: 2,
  problem:
    "A cyclist rides 36 km along a river path and stops after 2 hours and 15 minutes. How fast was the ride on average, in km/h?",
  setting: "cycling along a river",
  lookFor: ["converts the time to hours", "divides distance by time"],
  answer: {
    claim: {
      id: "k1",
      kind: "computation",
      text: "average speed",
      grounding: { mode: "computed", expr: "36 / 2.25" },
    },
    unit: "km/h",
  },
  check: { kind: "numeric", values: ["36 / 2.25"], tolerance: null, criteria: [1] },
  ...over,
});

describe("frameForMode", () => {
  it("maps each thread mode to what the person produces", () => {
    expect(frameForMode("learn")).toBe("problem");
    expect(frameForMode("practice")).toBe("problem");
    expect(frameForMode("studio")).toBe("design_constraint");
    expect(frameForMode("research")).toBe("test_design");
    expect(frameForMode("debug")).toBe("fault_diagnosis");
  });
});

describe("groundedValue", () => {
  it("evaluates a computed expression with the engine", () => {
    expect(groundedValue(draft())).toEqual({ ok: true, value: 16 });
  });
  it("is null when the answer is not a number", () => {
    expect(groundedValue(draft({ answer: null }))).toEqual({ ok: true, value: null });
  });
  it("rejects expressions that do not parse, use free variables or are not computed", () => {
    const bad = (expr: string, mode: "computed" | "general" = "computed") =>
      groundedValue(
        draft({
          answer: {
            claim: { id: "k1", kind: "computation", text: "x", grounding: { mode, expr } },
            unit: null,
          },
        }),
      );
    expect(bad("36 / ").ok).toBe(false);
    expect(bad("d / t").ok).toBe(false);
    expect(bad("36 / 2.25", "general")).toEqual({ ok: false, reason: "grounding.mode" });
  });
});

describe("leak and tolerance", () => {
  it("compares stated values within a relative tolerance", () => {
    expect(sameValue(16, 16.1)).toBe(true);
    expect(sameValue(16, 17)).toBe(false);
  });
  it("flags the result written in the problem but not a given equal to it", () => {
    expect(leaksValue("It reaches 16 km/h on average.", 16, "36 / 2.25")).toBe(true);
    expect(leaksValue("Multiply 3 by 1.", 3, "3 * 1")).toBe(false);
  });
});

describe("novelty", () => {
  it("flags a problem that repeats the worked example", () => {
    expect(pairOverlap("A train covers 120 km in 1.5 hours", input.original.title)).toBe(1);
    expect(
      noveltyProblems("A train covers 120 km in 1.5 hours, find the speed", [input.original.title]),
    ).toContain("novelty.overlap");
    expect(
      noveltyProblems("A bus does 120 km then 45 km, then 60 km", ["120 km, 45 km and 7"]),
    ).toContain("novelty.numbers");
  });
});

describe("draftProblems", () => {
  it("passes a new, grounded, leak-free draft that echoes the request", () => {
    expect(draftProblems(input, draft())).toEqual([]);
  });
  it("reports echo, mode fit, level and leaks", () => {
    const reasons = draftProblems(
      { ...input, mode: "studio", frame: "design_constraint" },
      draft({ level: 4, problem: "A cyclist averages 16 km/h over 36 km; check it." }),
    );
    expect(reasons).toEqual(
      expect.arrayContaining(["echo.frame", "frame.mode", "level.range", "leak.value"]),
    );
  });
  it("rejects an answer key that is not usable and a key that disagrees with the answer claim", () => {
    expect(
      draftProblems(
        input,
        draft({ check: { kind: "numeric", values: ["36 / "], tolerance: null, criteria: [1] } }),
      ),
    ).toContain("check.parse");
    expect(
      draftProblems(
        input,
        draft({ check: { kind: "numeric", values: ["36 / 2"], tolerance: null, criteria: [1] } }),
      ),
    ).toContain("check.answer");
    expect(
      draftProblems(
        input,
        draft({
          check: { kind: "numeric", values: ["36 / 2.25"], tolerance: null, criteria: [7] },
        }),
      ),
    ).toContain("check.criteria");
  });
  it("accepts a problem with no checkable result", () => {
    const open = draft({
      answer: null,
      check: { kind: "none", values: [], tolerance: null, criteria: [] },
      problem:
        "Sketch a plan to reduce the time a cyclist loses at traffic lights on a daily commute, and say what you would measure first.",
    });
    expect(draftProblems(input, open)).toEqual([]);
  });
  it("treats the rejected draft of a retry as a source the new problem must not repeat", () => {
    const rejected =
      "A cyclist rides 36 km along a river path and stops after 2 hours and 15 minutes. How fast was the ride on average, in km/h?";
    expect(
      draftProblems(
        { ...input, repair: { problem: rejected, reasons: ["novelty.overlap"] } },
        draft(),
      ),
    ).toContain("novelty.overlap");
    expect(draftProblems(input, draft())).toEqual([]);
  });
});

describe("challengeMoves", () => {
  it("forbids hints and scene shifts when the person works independently", () => {
    expect(challengeMoves("independent")).not.toContain("hint");
    expect(challengeMoves("independent")).not.toContain("shift_scene");
    expect(challengeMoves("stepped")).toContain("hint");
  });
});
