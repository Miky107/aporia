import { describe, expect, it } from "vitest";

import { splitQuestion } from "./questionSplit";

describe("splitQuestion", () => {
  it("takes the ¿…? sentence out of the narration", () => {
    expect(splitQuestion("Hola. ¿Qué ves?")).toEqual({ body: "Hola.", question: "¿Qué ves?" });
  });

  it("returns no question when the narration has none", () => {
    expect(splitQuestion("Sin pregunta.")).toEqual({ body: "Sin pregunta.", question: undefined });
  });

  it("uses the last question when there are several", () => {
    expect(splitQuestion("¿Y esto? Mira. ¿Por qué?")).toEqual({
      body: "¿Y esto? Mira.",
      question: "¿Por qué?",
    });
  });

  it("splits an unmarked question at the previous sentence boundary", () => {
    expect(splitQuestion("Piensa en ello. Y tú qué opinas?")).toEqual({
      body: "Piensa en ello.",
      question: "Y tú qué opinas?",
    });
  });

  it("keeps a lead-in clause with its question", () => {
    expect(
      splitQuestion(
        "Cada rectángulo usa su borde izquierdo. Si duplicas los rectángulos, ¿la suma sube?",
      ),
    ).toEqual({
      body: "Cada rectángulo usa su borde izquierdo.",
      question: "Si duplicas los rectángulos, ¿la suma sube?",
    });
  });

  it("starts the question after an earlier question", () => {
    expect(splitQuestion("¿Y esto? ¿Por qué?")).toEqual({
      body: "¿Y esto?",
      question: "¿Por qué?",
    });
  });

  it("collapses whitespace in the body", () => {
    expect(splitQuestion("Uno.\n\n  Dos. ¿Cuál?")).toEqual({
      body: "Uno. Dos.",
      question: "¿Cuál?",
    });
  });

  it("returns an empty body for an empty narration", () => {
    expect(splitQuestion("   ")).toEqual({ body: "", question: undefined });
  });
});

describe("splitQuestion abbreviations", () => {
  it("keeps a figure reference inside its question", () => {
    expect(splitQuestion("Mira el ciclo. En Fig. 1, ¿qué palabra falta?")).toEqual({
      body: "Mira el ciclo.",
      question: "En Fig. 1, ¿qué palabra falta?",
    });
  });

  it("does not split on a decimal point", () => {
    expect(splitQuestion("Usa 2.5 metros. Si vale 3.5, ¿cambia?").question).toBe(
      "Si vale 3.5, ¿cambia?",
    );
  });
});
