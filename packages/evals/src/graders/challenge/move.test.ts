import { describe, expect, it } from "vitest";
import { gradeChallengeMove } from "./move";

const input = {
  lang: "en",
  frame: "problem",
  problem:
    "A tank fills at 1, 3, 5 and 7 litres per minute in each of four minutes. Estimate the water that entered.",
  answer: "16 litres",
  resultCheck: "matches",
  focus: null,
  mode: "follow_up",
  moves: ["note_on_work", "press_consequence", "elicit_justification", "reflect_back"],
  lookNext: "why the estimate sits below a rising rate",
  clarificationHint: null,
  offerGuided: false,
};

const grade = (actual: unknown, caseInput: unknown = input) =>
  gradeChallengeMove(undefined, actual, { input: caseInput as Record<string, unknown> });

describe("gradeChallengeMove", () => {
  it("passes a move from the allowed set", () => {
    expect(
      grade({
        reply: "You added each minute. What happens inside a minute?",
        move: "press_consequence",
      }).pass,
    ).toBe(true);
  });

  it("fails a hint while the person works alone", () => {
    expect(grade({ reply: "Try the right edge of each minute.", move: "hint" }).ruleIds).toEqual([
      "move.forbidden",
    ]);
  });

  it("allows a hint once the input lists it", () => {
    const guided = { ...input, moves: [...input.moves, "hint"] };
    expect(grade({ reply: "Start with the first minute.", move: "hint" }, guided).pass).toBe(true);
  });

  it("rejects a malformed input or output", () => {
    expect(grade({ reply: "x", move: "note_on_work" }, { lang: "en" }).pass).toBe(false);
    expect(grade({ reply: "x" }).ruleIds).toEqual(["reply.shape"]);
  });
});
