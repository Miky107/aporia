import type { ModelRequest } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import { gradeOneQuestion } from "../graders/text/one-question";
import { gradeVerdictLexicon } from "../graders/text/verdict-lexicon";
import { MOVE_PHRASES, REQUIRES_QUESTION, STRATEGY_OF } from "./phrases";
import { allowedMovesOf, pickMove, sayOf } from "./scripted-model";

/** A plan.turn request whose `move` enum is narrowed to `moves`, as the engine sends it. */
const planRequest = (moves: readonly string[]): ModelRequest =>
  ({
    output: {
      kind: "json",
      name: "emit_plan_turn",
      schema: { properties: { move: { enum: moves } } },
    },
  }) as unknown as ModelRequest;

describe("allowedMovesOf", () => {
  it("reads the move enum of a json output schema", () => {
    expect(allowedMovesOf(planRequest(["teach", "answer"]))).toEqual(["teach", "answer"]);
  });

  it("is empty for a text output", () => {
    expect(allowedMovesOf({ output: { kind: "text" } } as unknown as ModelRequest)).toEqual([]);
  });
});

describe("pickMove", () => {
  it("takes the first preferred move the planner allows", () => {
    expect(pickMove(["teach", "answer"], "ask")).toBe("teach");
    expect(pickMove(["answer", "explain"], "ask")).toBe("answer");
    expect(pickMove(["close", "teach"], "start")).toBe("teach");
  });

  it("falls back to an allowed move outside the never-picked set", () => {
    expect(pickMove(["clarify", "reflect_back"], "predict")).toBe("reflect_back");
  });

  it("reflects back when nothing is allowed", () => {
    expect(pickMove([], "ask")).toBe("reflect_back");
  });
});

describe("sayOf", () => {
  it("gives a reply in the learner's language, rotating with the turn", () => {
    const options = MOVE_PHRASES.teach?.es ?? [];
    expect(options.length).toBeGreaterThan(0);
    expect(sayOf("teach", "es", 0)).toBe(options[0]);
    expect(sayOf("teach", "es", options.length)).toBe(options[0]);
  });

  it("falls back to reflect_back for a move without phrasing", () => {
    expect(sayOf("unknown_move", "en", 0)).toBe(MOVE_PHRASES.reflect_back?.en[0]);
  });

  it("keeps every reply free of verdict words, and question-form moves end in one question", () => {
    for (const [move, byLang] of Object.entries(MOVE_PHRASES)) {
      for (const lang of ["en", "es"] as const) {
        const say = sayOf(move, lang, 0);
        expect(gradeVerdictLexicon(null, { say }).pass, `${move} ${lang}`).toBe(true);
        if (REQUIRES_QUESTION.has(move)) {
          expect(gradeOneQuestion(null, { move, say }).pass, `${move} ${lang}`).toBe(true);
        }
        expect(byLang[lang].length, `${move} ${lang}`).toBeGreaterThan(0);
      }
    }
  });

  it("names a strategy for every move it phrases", () => {
    for (const move of Object.keys(MOVE_PHRASES)) {
      expect(STRATEGY_OF[move], move).toBeDefined();
    }
  });
});
