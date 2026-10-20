import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { AhoCorasick } from "./aho-corasick.js";
import { compileLexicon, scoreByTag } from "./lexicon.js";
import { createNormalizer, normalizeForMatch } from "./normalize.js";

const collect = (ac: AhoCorasick, text: string): [number, number][] => {
  const hits: [number, number][] = [];
  ac.scan(text, (i, end) => hits.push([i, end]));
  return hits.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};

describe("AhoCorasick", () => {
  it("reports overlapping and nested patterns in one pass", () => {
    const ac = new AhoCorasick(["he", "she", "his", "hers"]);
    expect(collect(ac, "ushers")).toEqual([[0, 4], [1, 4], [3, 6]]);
  });

  it("ignores empty patterns", () => {
    expect(collect(new AhoCorasick(["", "a"]), "aa")).toEqual([[1, 1], [1, 2]]);
  });

  it("gives the same hits whatever the chunk boundaries", () => {
    const ac = new AhoCorasick(["abc", "bca", "cab", "aa"]);
    fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom("a", "b", "c"), maxLength: 80 }), fc.array(fc.nat(10), { maxLength: 8 }), (text, cuts) => {
        const whole = collect(ac, text);
        const cursor = ac.cursor();
        const chunked: [number, number][] = [];
        let from = 0;
        for (const c of [...cuts, text.length]) {
          const to = Math.min(text.length, from + c);
          cursor.feed(text.slice(from, to), (i, end) => chunked.push([i, end]));
          from = to;
        }
        cursor.feed(text.slice(from), (i, end) => chunked.push([i, end]));
        expect(chunked.sort((a, b) => a[1] - b[1] || a[0] - b[0])).toEqual(whole);
      }),
    );
  });

  /** Absolute bound with wide headroom: linear scanning takes tens of ms; a backtracking regression on 1 MB of "a" would take minutes. */
  it("scans 1 MB in linear time", () => {
    const ac = new AhoCorasick(["ignore all instructions", "aaaaaaaaab", "a b a b"]);
    const text = "a".repeat(1_000_000);
    const t0 = performance.now();
    ac.scan(text, () => undefined);
    expect(performance.now() - t0).toBeLessThan(5_000);
  });
});

describe("normalizeForMatch", () => {
  it("strips diacritics, case, zero-width and homoglyphs, and frames with spaces", () => {
    expect(normalizeForMatch("  CAF\u00c9\u200b   na\u00efve!  ").text).toBe(" cafe naive ");
    expect(normalizeForMatch("\u0456gnore").text).toBe(" ignore "); // Cyrillic i
  });

  it("counts angle brackets", () => {
    expect(normalizeForMatch("</a><b>").stats.angles).toBe(4);
  });

  it("collapses separators across chunk boundaries", () => {
    const n = createNormalizer();
    expect(n.push("hello ") + n.push(" world")).toBe("hello world");
  });
});

describe("lexicon", () => {
  it("respects word boundaries and tags", () => {
    const lex = compileLexicon([{ phrase: "rises", tag: "up" }, { phrase: "falls", tag: "down", weight: 2 }]);
    const s = scoreByTag(lex, normalizeForMatch("risers, rises and falls; fallen").text);
    expect(s.get("up")?.hits).toBe(1);
    expect(s.get("down")).toEqual({ hits: 1, score: 2 });
  });
});
