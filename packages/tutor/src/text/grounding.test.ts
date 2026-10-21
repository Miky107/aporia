import { describe, expect, it } from "vitest";
import { isQuestionSentence, normalizeTerm, ungroundedAsks } from "./grounding.js";

describe("normalizeTerm", () => {
  it("ignores case, accents, underscores and punctuation", () => {
    expect(normalizeTerm("Bloque_de-memoria")).toBe("bloque de memoria");
    expect(normalizeTerm("  Transmisión, ")).toBe("transmision");
    expect(normalizeTerm("riemann_left")).toBe("riemann left");
  });
});

describe("ungroundedAsks", () => {
  it("treats no asks as grounded", () => {
    expect(ungroundedAsks({ asks: [] }, [], "")).toEqual([]);
  });

  it("finds an asked concept that nothing shown or said introduces", () => {
    const shown = ["Un circuito es un camino por donde pasa la corriente."];
    expect(ungroundedAsks({ asks: ["bloque"] }, shown, "")).toEqual(["bloque"]);
  });

  it("accepts a concept introduced by the explanation, the learner's words or the scene", () => {
    const grounding = {
      asks: ["transistor", "celular", "riemann_left"],
      conceptIds: ["riemann_left"],
    };
    expect(ungroundedAsks(grounding, ["Un transistor es un interruptor."], "celulares")).toEqual(
      [],
    );
    expect(ungroundedAsks({ asks: ["celular"] }, [], "Cómo funciona un celular")).toEqual([]);
    expect(
      ungroundedAsks({ asks: ["riemann_left"], conceptIds: ["riemann_left"] }, [], ""),
    ).toEqual([]);
  });

  it("treats an ask with no letters as ungrounded", () => {
    expect(ungroundedAsks({ asks: ["?"] }, ["Algo."], "")).toEqual(["?"]);
  });
});

describe("isQuestionSentence", () => {
  it("recognises a sentence that closes with a question mark", () => {
    expect(isQuestionSentence("¿Qué guarda el bloque?")).toBe(true);
    expect(isQuestionSentence("What happens next?”")).toBe(true);
    expect(isQuestionSentence("Think about the area.")).toBe(false);
    expect(isQuestionSentence("Is it? Yes.")).toBe(false);
  });
});
