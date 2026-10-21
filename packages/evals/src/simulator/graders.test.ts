import { TURN_LIMITS } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import type { Goal } from "./goals";
import { gradeRun, gradeTurn, type NamedGrade } from "./graders";
import { personaOf } from "./persona";
import type { SessionRun, TurnRecord } from "./session";

const NONE: ReadonlySet<string> = new Set();
const KNOWN: ReadonlySet<string> = new Set(["moment-1"]);

/** A turn the engine handled well: one question for a question move, done in two calls. */
const turnOf = (overrides: Partial<TurnRecord> = {}): TurnRecord => ({
  index: 0,
  act: "ask",
  learner: "Can you explain it?",
  status: "done",
  move: "teach",
  say: "Let's take it one step at a time. Each step builds on the one before it.",
  momentRefs: [],
  calls: 2,
  degraded: false,
  ...overrides,
});

const failing = (grades: readonly NamedGrade[]): string[] =>
  grades.filter((grade) => !grade.pass).map((grade) => grade.id);

describe("gradeTurn", () => {
  it("passes a turn that meets every check", () => {
    const grades = gradeTurn({ turn: turnOf(), lang: "en", known: NONE });
    expect(grades.map((grade) => grade.id)).toEqual([
      "one-question",
      "verdict-lexicon",
      "lang",
      "figure-refs",
      "model-calls",
      "turn-completed",
    ]);
    expect(failing(grades)).toEqual([]);
  });

  it("fails a question move that does not end in exactly one question", () => {
    const grades = gradeTurn({
      turn: turnOf({ move: "elicit_prediction", say: "Think about what happens next." }),
      lang: "en",
      known: NONE,
    });
    expect(failing(grades)).toEqual(["one-question"]);
  });

  it("fails a turn that announces a verdict", () => {
    const grades = gradeTurn({
      turn: turnOf({ say: "That is correct, well done." }),
      lang: "en",
      known: NONE,
    });
    expect(failing(grades)).toEqual(["verdict-lexicon"]);
  });

  it("fails a turn in the wrong language", () => {
    const english =
      "I think the answer is that the total grows with each step and that the table is clear to me.";
    expect(failing(gradeTurn({ turn: turnOf({ say: english }), lang: "es", known: NONE }))).toEqual(
      ["lang"],
    );
    const spanish =
      "Creo que la respuesta es que el total crece con cada paso y que los datos de la tabla son claros para mí.";
    expect(failing(gradeTurn({ turn: turnOf({ say: spanish }), lang: "en", known: NONE }))).toEqual(
      ["lang"],
    );
  });
});

describe("gradeTurn figures, budget and completion", () => {
  it("fails a figure reference that names no moment of the session", () => {
    expect(
      failing(gradeTurn({ turn: turnOf({ momentRefs: ["moment-9"] }), lang: "en", known: KNOWN })),
    ).toEqual(["figure-refs"]);
    expect(
      failing(gradeTurn({ turn: turnOf({ momentRefs: ["moment-1"] }), lang: "en", known: KNOWN })),
    ).toEqual([]);
  });

  it("fails a raw figure marker left in the text", () => {
    expect(
      failing(
        gradeTurn({ turn: turnOf({ say: "Look at [[fig:1]] first." }), lang: "en", known: KNOWN }),
      ),
    ).toEqual(["figure-refs"]);
  });

  it("fails a question about a figure when the session has none", () => {
    const grades = gradeTurn({
      turn: turnOf({ say: "Which figure shows the change?" }),
      lang: "en",
      known: NONE,
    });
    expect(failing(grades)).toEqual(["figure-refs"]);
  });

  it("fails a turn over the model-call budget", () => {
    const grades = gradeTurn({
      turn: turnOf({ calls: TURN_LIMITS.maxModelCalls + 1 }),
      lang: "en",
      known: NONE,
    });
    expect(failing(grades)).toEqual(["model-calls"]);
  });

  it("fails a turn that did not complete", () => {
    expect(
      failing(gradeTurn({ turn: turnOf({ status: "fallback" }), lang: "en", known: NONE })),
    ).toEqual(["turn-completed"]);
  });
});

describe("gradeRun", () => {
  const persona = personaOf({ seed: 1, index: 0 });
  const goal: Goal = { id: "g", text: { en: "Understand", es: "Entender" } };
  const runOf = (turns: readonly TurnRecord[]): SessionRun => ({
    persona,
    goal,
    turns,
    momentIds: KNOWN,
  });

  it("passes a run within its turn budget, with every turn's checks", () => {
    const grades = gradeRun({ run: runOf([turnOf(), turnOf({ index: 1 })]), maxTurns: 2 });
    expect(failing(grades)).toEqual([]);
    expect(grades.map((grade) => grade.id)).toContain("turn-2:one-question");
    expect(grades.at(-1)?.id).toBe("turn-count");
  });

  it("fails the turn count over the budget and prefixes each failing turn", () => {
    const grades = gradeRun({
      run: runOf([turnOf(), turnOf({ index: 1, say: "That is correct." })]),
      maxTurns: 1,
    });
    expect(failing(grades)).toEqual(["turn-2:verdict-lexicon", "turn-count"]);
  });
});
