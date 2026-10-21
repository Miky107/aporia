import { describe, expect, it } from "vitest";
import { GROUNDED_QUESTION_RULE, gradeGroundedQuestion, sentencesOfSay } from "./grounded-question";

const EXPLAIN = "Un circuito es un camino cerrado por donde pasa la corriente.";
const DEVICE = "Dentro del celular, miles de transistores dirigen esa corriente.";

const plan = (over: Record<string, unknown>): Record<string, unknown> => ({
  move: "teach",
  scene: null,
  asks: [],
  ...over,
});

const grade = (actual: Record<string, unknown>, text = "") =>
  gradeGroundedQuestion(undefined, actual, { input: { text } });

describe("gradeGroundedQuestion", () => {
  it("passes an opening that explains first and asks about a concept it introduced", () => {
    const result = grade(
      plan({
        say: [EXPLAIN, DEVICE, "¿Qué pasaría si uno de esos transistores dejara de conducir?"],
        asks: ["transistor"],
      }),
      "¿Cómo funcionan los circuitos dentro del celular?",
    );
    expect(result).toEqual({ pass: true, score: 1, details: "1 question(s) grounded" });
  });

  it("fails the original bug: a question about a term nothing introduced", () => {
    const result = grade(
      plan({ say: [EXPLAIN, DEVICE, "¿Qué guarda el bloque?"], asks: ["bloque"] }),
      "¿Cómo funcionan los circuitos dentro del celular?",
    );
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual([GROUNDED_QUESTION_RULE]);
    expect(result.details).toContain("bloque");
  });
});

describe("gradeGroundedQuestion: teaching and declared asks", () => {
  it("fails a teach turn that asks after a single statement", () => {
    const result = grade(
      plan({ say: [EXPLAIN, "¿Qué pasa con la corriente?"], asks: ["corriente"] }),
    );
    expect(result.pass).toBe(false);
    expect(result.details).toContain("teach asks after 1 statement(s)");
  });

  it("fails a question that declares no asks", () => {
    const result = grade(plan({ say: [EXPLAIN, DEVICE, "¿Qué pasa después?"], asks: undefined }));
    expect(result.pass).toBe(false);
    expect(result.details).toContain("question without declared asks");
  });

  it("passes a turn without a question, whatever it declares", () => {
    const result = grade(plan({ move: "answer", say: [EXPLAIN, DEVICE], asks: [] }));
    expect(result).toEqual({ pass: true, score: 1, details: "no question to ground" });
  });

  it("counts a concept the learner wrote as introduced", () => {
    const result = grade(
      plan({
        say: [EXPLAIN, DEVICE, "¿Qué hace la batería del celular cuando se descarga?"],
        asks: ["celular"],
      }),
      "¿Cómo funcionan los circuitos dentro del celular?",
    );
    expect(result.pass).toBe(true);
  });

  it("counts a concept id of the planned scene as shown", () => {
    const result = grade(
      plan({
        say: [EXPLAIN, DEVICE, "¿Qué ocurre con el interruptor abierto?"],
        scene: {
          action: "new",
          kind: "custom",
          intent: "un circuito",
          conceptIds: ["interruptor"],
        },
        asks: ["interruptor"],
      }),
    );
    expect(result.pass).toBe(true);
  });

  it("reads a joined string say the way the tutor stores it", () => {
    const joined = `${EXPLAIN} ${DEVICE} ¿Qué guarda el bloque?`;
    const result = grade(plan({ say: joined, asks: ["bloque"] }));
    expect(result.pass).toBe(false);
  });

  it("fails when there is no learner-facing text", () => {
    expect(grade(plan({ say: "" })).pass).toBe(false);
  });
});

describe("sentencesOfSay", () => {
  it("splits a joined string after each sentence end and keeps array sentences whole", () => {
    expect(sentencesOfSay("Uno. Dos? Tres!")).toEqual(["Uno.", "Dos?", "Tres!"]);
    expect(sentencesOfSay(["Uno. Dos.", "¿Tres?"])).toEqual(["Uno. Dos.", "¿Tres?"]);
  });
});
