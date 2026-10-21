import { describe, expect, it } from "vitest";
import { compileExpression } from "../engine/expr.js";
import { decide } from "../engine/decide.js";
import { filterMoves, INTENT_MOVES } from "../engine/moves.js";
import { compareWithTruth, computeTruth, expectedAnswerOf } from "../engine/probe.js";
import { adjustedConfidence, readingOf } from "../engine/thresholds.js";
import { EMPTY_THREAD } from "../ports/memory-context.js";
import { functionSpec, grammarSpec, interpretationOf, timelineSpec } from "../testing/index.js";

type Question = NonNullable<ReturnType<typeof functionSpec>["question"]>;
const withQuestion = (
  spec: ReturnType<typeof functionSpec>,
  over: Partial<Question>,
): ReturnType<typeof functionSpec> => ({
  ...spec,
  question: { ...(spec.question as Question), ...over },
});

describe("computeTruth", () => {
  it("sweeps a readout for a direction", () => {
    expect(computeTruth(functionSpec())).toEqual({ kind: "direction", value: "up" });
  });
  it("answers a value question with the end of the sweep", () => {
    const spec = functionSpec();
    const value = computeTruth(withQuestion(spec, { expects: { kind: "value" } }));
    expect(value?.kind).toBe("value");
  });
  it("orders timeline events from the model data", () => {
    expect(computeTruth(timelineSpec())).toEqual({
      kind: "order",
      value: ["Estates General", "Storming of the Bastille"],
    });
  });
  it("looks up a form and refers to spans", () => {
    const spec = grammarSpec();
    const withForm = { ...spec, model: { ...spec.model, data: { form: "speaks" } } };
    expect(computeTruth(withForm)).toEqual({ kind: "form", value: "speaks" });
    expect(computeTruth(spec)).toBeUndefined();
    expect(computeTruth(withQuestion(spec, { probe: { span: [2, 5] } }))).toEqual({
      kind: "span_ref",
      value: [2, 5],
    });
  });
  it("has no truth without a probe or a readable readout", () => {
    expect(computeTruth({ ...functionSpec(), question: undefined })).toBeUndefined();
    const spec = functionSpec();
    expect(
      computeTruth(withQuestion(spec, { probe: { param: "n", readout: "nope", from: 1, to: 2 } })),
    ).toBeUndefined();
    expect(computeTruth(withQuestion(spec, { probe: { param: "n" } }))).toBeUndefined();
  });
});

describe("compareWithTruth", () => {
  it("matches, mismatches and refuses to guess across kinds", () => {
    expect(
      compareWithTruth({ kind: "direction", value: "up" }, { kind: "direction", value: "up" }),
    ).toBe("match");
    expect(
      compareWithTruth({ kind: "direction", value: "up" }, { kind: "direction", value: "down" }),
    ).toBe("mismatch");
    expect(compareWithTruth({ kind: "direction", value: "up" }, { kind: "value", value: 3 })).toBe(
      "unknown",
    );
    expect(compareWithTruth({ kind: "direction", value: "up" }, undefined)).toBe("unknown");
    expect(compareWithTruth({ kind: "value", value: 100 }, { kind: "value", value: 101 })).toBe(
      "match",
    );
    expect(compareWithTruth({ kind: "value", value: 100 }, { kind: "value", value: "x" })).toBe(
      "mismatch",
    );
    expect(
      compareWithTruth({ kind: "order", value: ["a", "b"] }, { kind: "order", value: ["A", " b"] }),
    ).toBe("match");
    expect(
      compareWithTruth({ kind: "order", value: ["a", "b"] }, { kind: "order", value: ["b", "a"] }),
    ).toBe("mismatch");
    expect(
      compareWithTruth({ kind: "form", value: "speaks" }, { kind: "form", value: " SPEAKS " }),
    ).toBe("match");
    expect(
      compareWithTruth({ kind: "span_ref", value: [2, 5] }, { kind: "span_ref", value: [4, 9] }),
    ).toBe("match");
    expect(
      compareWithTruth({ kind: "span_ref", value: [2, 5] }, { kind: "span_ref", value: [6, 9] }),
    ).toBe("mismatch");
    expect(
      compareWithTruth({ kind: "span_ref", value: [2, 5] }, { kind: "span_ref", value: "no" }),
    ).toBe("mismatch");
  });
  it("exposes only direction and value to the output guard", () => {
    expect(expectedAnswerOf({ kind: "direction", value: "up" })).toEqual({
      kind: "direction",
      value: "up",
    });
    expect(expectedAnswerOf({ kind: "value", value: 3 })).toEqual({ kind: "value", value: 3 });
    expect(expectedAnswerOf({ kind: "form", value: "x" })).toBeUndefined();
    expect(expectedAnswerOf(undefined)).toBeUndefined();
  });
});

describe("compileExpression", () => {
  const holds = (src: string, scope: Record<string, unknown> = {}): boolean =>
    compileExpression(src)(scope);
  it("evaluates comparisons, boolean logic and paths", () => {
    expect(holds("ladderRung >= 2", { ladderRung: 3 })).toBe(true);
    expect(holds("ladderRung >= 2 && safety", { ladderRung: 3, safety: false })).toBe(false);
    expect(holds("a || b", { a: false, b: true })).toBe(true);
    expect(holds("!a", { a: false })).toBe(true);
    expect(holds("learner.autonomy == 'guided'", { learner: { autonomy: "guided" } })).toBe(true);
    expect(holds("learner.autonomy != 'guided'", { learner: { autonomy: "guided" } })).toBe(false);
    expect(holds("(a < 3) && (b > 1)", { a: 1, b: 2 })).toBe(true);
    expect(holds("missing.path")).toBe(false);
  });
  it("rejects what it cannot parse", () => {
    expect(() => compileExpression("a ? b")).toThrow();
  });
});

describe("thresholds and move filters", () => {
  it("reads confidence into accept, reflect or clarify", () => {
    expect(readingOf(0.95, false, 0)).toBe("accept");
    expect(readingOf(0.1, false, 0)).toBe("clarify");
    expect(readingOf(0.95, true, 0)).toBe("clarify");
    expect(readingOf(0.1, false, 9)).toBe("reflect");
  });
  it("lowers trust in a shaky voice transcript", () => {
    const i = interpretationOf({ confidence: 0.8 }) as never;
    const text = { clientSeq: 0, lang: "en", modality: "text", text: "x" } as const;
    const voice = {
      clientSeq: 0,
      lang: "en",
      modality: "voice",
      text: "x",
      voice: { sttConfidence: 0.2 },
    } as never;
    expect(adjustedConfidence(i, voice)).toBeLessThanOrEqual(adjustedConfidence(i, text));
  });
  it("never returns an empty move set", () => {
    expect(filterMoves(["hint"], { safety: true }).moves.length).toBeGreaterThan(0);
    expect(filterMoves([], {}).moves).toEqual(["reflect_back"]);
  });
});

describe("representation by need (ADR-035)", () => {
  const utterance = {
    clientSeq: 0,
    lang: "en",
    modality: "text",
    text: "What is an integral?",
  } as const;
  const state = EMPTY_THREAD("thread-1");

  it("allows answer and teach for a plain question with no figure, without requiring a scene", () => {
    const decision = decide({
      interpretation: interpretationOf({ intent: "question" }) as never,
      utterance,
      state,
    });
    expect(decision.kind).toBe("plan");
    if (decision.kind !== "plan") return;
    expect(decision.constraints.allowedMoves).toEqual(expect.arrayContaining(["teach", "answer"]));
    expect(decision.constraints.sceneRequired).toBe(false);
  });

  it("requires a scene when the learner asks for a figure", () => {
    const decision = decide({
      interpretation: interpretationOf({ intent: "question", request: "figure" }) as never,
      utterance,
      state,
    });
    expect(decision.kind).toBe("plan");
    if (decision.kind !== "plan") return;
    expect(decision.constraints.sceneRequired).toBe(true);
  });

  it("lists note_on_work for a justification and answer among the question moves", () => {
    expect(INTENT_MOVES.justification).toContain("note_on_work");
    expect(INTENT_MOVES.correction).toContain("note_on_work");
    expect(INTENT_MOVES.meta).toContain("note_on_work");
    expect(INTENT_MOVES.question).toContain("answer");
    expect(INTENT_MOVES.request_hint).toContain("answer");
    expect(INTENT_MOVES.safety_concern).toEqual(["answer_briefly", "close"]);
  });
});
