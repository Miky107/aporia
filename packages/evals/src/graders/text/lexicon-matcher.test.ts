import { describe, expect, it } from "vitest";
import { lexiconId, lexiconMatcher } from "./lexicon-matcher";

describe("lexiconMatcher", () => {
  it("defaults to English and resolves ids through the generated index", () => {
    expect(lexiconId("verdicts")).toBe("verdicts.en");
    expect(lexiconId("verdicts", "es-MX")).toBe("verdicts.es");
    expect(lexiconId("verdicts", "fr")).toBe("verdicts.en");
    expect(lexiconMatcher("verdicts").tagsIn("That's right, well done.")).toContain("verdict");
  });

  it("scans the requested language only", () => {
    expect(lexiconMatcher("verdicts", "es").tagsIn("Muy bien, tienes razón.")).toContain("verdict");
    expect(lexiconMatcher("verdicts", "es").tagsIn("That's right.")).toEqual([]);
    expect(lexiconMatcher("verdicts", "xx")).toBe(lexiconMatcher("verdicts", "en"));
  });
});
