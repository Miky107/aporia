import { describe, expect, it } from "vitest";

import { takeSentences } from "./speakSentences";

describe("takeSentences", () => {
  it("returns only complete sentences while the text streams", () => {
    const batch = takeSentences("Hola. Esto es una pru", 0, false);
    expect(batch.sentences).toEqual(["Hola."]);
    expect(batch.next).toBe("Hola. ".length);
  });

  it("continues from the previous offset without repeating", () => {
    const text = "Uno. Dos. Tres";
    const first = takeSentences(text, 0, false);
    const second = takeSentences(`${text} y cuatro.`, first.next, false);
    expect(first.sentences).toEqual(["Uno.", "Dos."]);
    expect(second.sentences).toEqual([]);
    const done = takeSentences(`${text} y cuatro.`, second.next, true);
    expect(done.sentences).toEqual(["Tres y cuatro."]);
  });

  it("does not cut a decimal point and splits on question marks and newlines", () => {
    expect(takeSentences("Vale 3.14 aprox. ¿Ves? Sí\nNo", 0, true).sentences).toEqual([
      "Vale 3.14 aprox.",
      "¿Ves?",
      "Sí",
      "No",
    ]);
  });

  it("flushes nothing when the text is empty", () => {
    expect(takeSentences("", 0, true)).toEqual({ sentences: [], next: 0 });
  });
});
