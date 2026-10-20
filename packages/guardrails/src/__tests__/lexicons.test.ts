import { describe, expect, it } from "vitest";
import { lexiconEntries, resolveLang, tagsOf } from "../lexicons/source.js";
import { HEDGE_LEXICON, verdictLexicon, directionLexicon } from "../lexicons/style.js";
import { fromPolicy } from "../registry.js";
import { makeContext } from "../testing.js";

const kit = fromPolicy({});
const awaiting = (value: "up" | "down", lang?: string) =>
  makeContext({ moment: { state: "awaiting_prediction", expected: { kind: "direction", value } }, ...(lang === undefined ? {} : { lang }) });

describe("lexicon source", () => {
  it("resolves langs to supported bases and falls back to en", () => {
    expect(resolveLang("es-MX")).toBe("es");
    expect(resolveLang("EN")).toBe("en");
    expect(resolveLang("fr")).toBe("en");
    expect(resolveLang(undefined)).toBe("en");
  });

  it("merges every language without a lang and narrows with one", () => {
    const merged = lexiconEntries("verdicts").map((e) => e.phrase);
    expect(merged).toContain("that's right");
    expect(merged).toContain("tienes razón");
    expect(lexiconEntries("verdicts", "es").map((e) => e.phrase)).not.toContain("that's right");
    expect(lexiconEntries("verdicts", "fr")).toBe(lexiconEntries("verdicts", "en"));
    expect(lexiconEntries("verdicts", "en")).toBe(lexiconEntries("verdicts", "en"));
  });

  it("exposes tags and non-empty style lexicons", () => {
    expect(tagsOf("injection").length).toBeGreaterThan(0);
    expect(HEDGE_LEXICON.length).toBeGreaterThan(0);
    expect(verdictLexicon("en").length).toBeGreaterThan(0);
    expect(directionLexicon("es").length).toBeGreaterThan(0);
  });
});

describe("lang-aware output guards", () => {
  it("flags English verdict words and passes a neutral English reply", () => {
    const ctx = awaiting("down", "en");
    expect(kit.text.check("That's right, keep going.", ctx).verdict).toBe("flag");
    expect(kit.text.check("Let's try the simplest case, n = 1.", ctx).verdict).toBe("pass");
  });

  it("blocks English direction leaks in en and Spanish ones in es", () => {
    expect(kit.text.check("The sum goes up quickly.", awaiting("up", "en")).verdict).toBe("block");
    expect(kit.text.check("Pues la suma sube.", awaiting("up", "es")).verdict).toBe("block");
  });

  it("falls back to en for an unsupported turn lang", () => {
    expect(kit.text.check("The sum goes up quickly.", awaiting("up", "fr")).verdict).toBe("block");
  });
});
