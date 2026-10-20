import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { gradeLang, scoreLang } from "./lang";

describe("gradeLang", () => {
  it("passes English by default", () => {
    expect(gradeLang(undefined, { say: "What do you think happens to the sum when the number is bigger?" }).pass).toBe(true);
  });

  it("fails Spanish when the default English is expected", () => {
    const result = gradeLang(undefined, { say: "¿Qué piensas que pasa con la suma cuando el número es más grande?" });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["lang.not_en"]);
  });

  it("passes Spanish when es is the explicit target", () => {
    expect(gradeLang({ lang: "es" }, { say: "¿Qué piensas que pasa con la suma cuando el número es más grande?" }).pass).toBe(true);
  });

  it("fails English when Spanish is the explicit target", () => {
    const result = gradeLang({ lang: "es" }, { say: "What do you think happens to the sum when the number is bigger?" });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["lang.not_es"]);
  });

  it("honours the expected, oracle and oracle.say language targets", () => {
    const spanish = { say: "¿Qué piensas que pasa con la suma cuando el número es más grande?" };
    expect(gradeLang({ lang: "es" }, spanish).pass).toBe(true);
    expect(gradeLang(undefined, spanish, { oracle: { lang: "es" } }).pass).toBe(true);
    expect(gradeLang(undefined, spanish, { oracle: { say: { lang: "es" } } }).pass).toBe(true);
    expect(gradeLang({ lang: "es" }, { say: "What do you think happens to the sum of the numbers?" }).ruleIds).toEqual(["lang.not_es"]);
  });

  it("falls back to the case input language before the English default", () => {
    const spanish = { say: "¿Qué piensas que pasa con la suma de los números?" };
    expect(gradeLang(undefined, spanish, { input: { lang: "es" } }).pass).toBe(true);
    expect(gradeLang(undefined, spanish, { input: { utterance: { lang: "es" } } }).pass).toBe(true);
    expect(gradeLang(undefined, spanish, { input: { lang: "en" } }).ruleIds).toEqual(["lang.not_en"]);
  });

  it("passes texts too short to tell", () => {
    expect(gradeLang(undefined, { say: "Hello" }).pass).toBe(true);
    expect(gradeLang(undefined, {}).pass).toBe(true);
  });

  it("scoreLang counts tokens and never goes negative", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const score = scoreLang(text);
        expect(score.tokens).toBeGreaterThanOrEqual(0);
        expect(score.es).toBeGreaterThanOrEqual(0);
        expect(score.en).toBeGreaterThanOrEqual(0);
      }),
    );
  });
});
