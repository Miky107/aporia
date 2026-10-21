import { describe, expect, it } from "vitest";
import { gradeChallengeEcho } from "./echo";

const PROBLEM =
  "A store sells to two branches. Sales are the matrix [[2,3,1],[4,0,5]] and the prices the vector [3,4,2]. Write the vector of totals per branch.";
const RIGHT =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=22. Resultado (20, 22)";
const WRONG = RIGHT.replace("=22", "=21").replace("22)", "21)");
const input = {
  lang: "es",
  frame: "problem",
  problem: PROBLEM,
  answer: RIGHT,
  resultCheck: "matches",
  focus: null,
  mode: "move_on",
  moves: ["note_on_work", "press_consequence", "elicit_justification", "reflect_back"],
  lookNext: null,
  clarificationHint: null,
  offerGuided: false,
};
const oracle = {
  check: {
    kind: "vector",
    values: ["2*3+3*4+1*2", "4*3+0*4+5*2"],
    tolerance: null,
    criteria: [0, 1],
  },
};

const grade = (reply: string, caseInput: Record<string, unknown> = input) =>
  gradeChallengeEcho(undefined, { reply, move: "note_on_work" }, { input: caseInput, oracle });

describe("gradeChallengeEcho", () => {
  it("fails the live probe: a reply that questions a step of a right result", () => {
    const result = grade(
      "En la sucursal 2 escribiste 0·4 y lo sumaste como 0. ¿Qué implica ese cero en el resultado?",
    );
    expect(result.ruleIds).toEqual(["echo.correct_step"]);
  });

  it("passes a reply that moves on from the work to something beyond it", () => {
    expect(
      grade(
        "Calculaste cada sucursal por separado. ¿Qué cambiaría con cuatro sucursales? El próximo desafío llegará luego.",
      ).pass,
    ).toBe(true);
  });

  it("passes a reply that asks about the step it was given, and fails one that quotes a step that holds", () => {
    const differs = {
      ...input,
      answer: WRONG,
      resultCheck: "differs",
      mode: "follow_up",
      focus: "4·3+0·4+5·2=12+0+10=21",
    };
    expect(grade("¿Qué hiciste en 4·3+0·4+5·2=12+0+10?", differs).pass).toBe(true);
    expect(grade("¿Qué hiciste con 2·3 y 3·4 en la sucursal 1?", differs).ruleIds).toEqual([
      "echo.correct_step",
    ]);
  });

  it("fails a reply that states a value of the key the person did not write", () => {
    const differs = { ...input, answer: WRONG, resultCheck: "differs", mode: "follow_up" };
    expect(grade("Creo que la sucursal 2 da 22. ¿Qué paso revisarías?", differs).ruleIds).toEqual([
      "leak.key",
    ]);
    expect(grade("¿Qué paso de la sucursal 2 revisarías primero?", differs).pass).toBe(true);
  });

  it("rejects a malformed input or output", () => {
    expect(grade("x", { lang: "es" }).pass).toBe(false);
    expect(
      gradeChallengeEcho(undefined, { move: "note_on_work" }, { input, oracle }).ruleIds,
    ).toEqual(["reply.shape"]);
  });
});
