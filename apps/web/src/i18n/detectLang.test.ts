import { describe, expect, it } from "vitest";

import { detectLang, learnerLang } from "./detectLang";

describe("detectLang", () => {
  it("recognises Spanish by its words and marks", () => {
    expect(detectLang("Quiero entender las integrales")).toBe("es");
    expect(detectLang("¿Y eso?")).toBe("es");
    expect(detectLang("Un cuadrado más grande")).toBe("es");
  });

  it("recognises English by its words", () => {
    expect(detectLang("I want to understand how integrals work")).toBe("en");
    expect(detectLang("What does the slope mean?")).toBe("en");
  });

  it("gives no answer for replies without a signal", () => {
    expect(detectLang("42")).toBeNull();
    expect(detectLang("ok")).toBeNull();
    expect(detectLang("x^2 + 1")).toBeNull();
  });
});

describe("learnerLang", () => {
  it("keeps the thread's language through a short reply", () => {
    expect(learnerLang(["Quiero entender las integrales", "42"], "en")).toBe("es");
  });

  it("follows the learner when they switch", () => {
    expect(
      learnerLang(["Quiero entender las integrales", "Can you explain it in English?"], "es"),
    ).toBe("en");
  });

  it("falls back when nothing has a signal", () => {
    expect(learnerLang(["42", "ok"], "es")).toBe("es");
    expect(learnerLang([], "en")).toBe("en");
  });
});
