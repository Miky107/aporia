import { describe, expect, it } from "vitest";
import { createMatcher } from "../text/aho-corasick.js";
import { sentenceGateGuard, sentencesOf } from "../text/sentence-guard.js";
import { capWords } from "../text/word-cap.js";
import { resolveMarkers } from "../text/fig-markers.js";
import { verdictMatcher } from "../text/lexicon.js";
import { createOutputGuard, standaloneContext } from "../text/output-guard.js";
import { SentenceGate } from "../text/sentence-gate.js";
import { SentenceSplitter, splitSentences } from "../text/sentences.js";

const gate = (lang = "en"): SentenceGate => new SentenceGate({ verdict: verdictMatcher(lang) });

describe("sentence gate", () => {
  it("drops verdict sentences", () => {
    const g = gate();
    const out = g.feed("Correct, well done! Look at the figure. ").concat(g.end());
    expect(out.map((s) => s.text)).toEqual(["Look at the figure."]);
    expect(g.stats.dropped).toContain("verdict");
  });
  it("cuts after the first question and drops what follows", () => {
    const g = gate();
    const out = [
      ...g.feed("Look at the curve. What happens to n? Also the sum rises. "),
      ...g.end(),
    ];
    expect(out.map((s) => s.text)).toEqual(["Look at the curve.", "What happens to n?"]);
    expect(g.stats.dropped).toContain("after_question");
  });
  it("cuts a sentence that continues after its question mark", () => {
    const g = gate();
    expect([...g.feed("What if n grows? Think about it."), ...g.end()].map((s) => s.text)).toEqual([
      "What if n grows?",
    ]);
  });
  it("caps the number of sentences", () => {
    const g = new SentenceGate({ verdict: createMatcher([]), maxSentences: 1 });
    expect([...g.feed("One. Two. Three."), ...g.end()]).toHaveLength(1);
    expect(g.stats.dropped).toContain("max_sentences");
  });
  it("is a pure function of the chunks", () => {
    const run = (chunks: string[]): string[] => {
      const g = gate();
      return [...chunks.flatMap((c) => g.feed(c)), ...g.end()].map((s) => s.text);
    };
    const whole = run(["Look at this. Now think about n. What do you think?"]);
    expect(run(["Look at th", "is. Now think ab", "out n. What do ", "you think?"])).toEqual(whole);
  });
  it("marks sentences carrying a figure marker", () => {
    const g = gate();
    const out = [...g.feed("Look [[fig]]. And also [[fig:2]]."), ...g.end()];
    expect(out.map((s) => s.marker)).toEqual([{}, { figNumber: 2 }]);
  });
});

describe("sentence splitter", () => {
  it("does not split on decimals or abbreviations of figures", () => {
    expect(splitSentences("The sum is about 2.5. Fig. 1 shows it.")).toHaveLength(2);
    const s = new SentenceSplitter();
    expect(s.push("Hello. Than")).toEqual(["Hello."]);
    expect(s.flush()).toEqual(["Than"]);
  });
});

describe("figure markers", () => {
  const figures = [{ figNumber: 2, momentId: "m2" }];
  const ctx = { figures, primary: figures[0] };
  it("resolves bare and numbered markers to Fig. N with a momentRef", () => {
    const out = resolveMarkers(
      [
        { text: "Look [[fig]].", marker: {} },
        { text: "Compare with [[fig:2]].", marker: { figNumber: 2 } },
      ],
      ctx,
    );
    expect(out).toEqual([
      { text: "Look Fig. 2.", momentRef: "m2" },
      { text: "Compare with Fig. 2.", momentRef: "m2" },
    ]);
  });
  it("drops an unresolvable marker sentence and writes nothing in its place", () => {
    const out = resolveMarkers(
      [
        { text: "See [[fig:9]].", marker: { figNumber: 9 } },
        { text: "And [[fig]].", marker: {} },
        { text: "Keep going." },
      ],
      { ...ctx, primary: undefined },
    );
    expect(out).toEqual([{ text: "Keep going." }]);
  });
});

describe("word cap", () => {
  const long =
    "Think about each rectangle as a piece of a jigsaw that settles under the curve, and see how the pieces cover almost all of the space";

  it("keeps short sentences whole", () => {
    expect(capWords("Look at the figure.")).toEqual(["Look at the figure."]);
  });

  it("splits at a soft break inside the limit and loses no word", () => {
    const pieces = capWords(long);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.split(/\s+/).length).toBeLessThanOrEqual(18);
    expect(pieces.join(" ").split(/\s+/).length).toBe(long.split(/\s+/).length);
    expect(pieces.slice(0, -1).every((p) => /[.!?]$/.test(p))).toBe(true);
  });

  it("starts each split clause with a capital", () => {
    const text =
      "Count the squares under the curve, then compare them with the rectangles, and see what changes";
    expect(capWords(text, 8)).toEqual([
      "Count the squares under the curve.",
      "Then compare them with the rectangles.",
      "And see what changes",
    ]);
    expect(capWords("Mira cómo crece el área sombreada, ¿y si duplicas n?", 6)).toEqual([
      "Mira cómo crece el área sombreada.",
      "¿Y si duplicas n?",
    ]);
  });

  it("leaves symbols and words with their own casing as written when they open a clause", () => {
    expect(capWords("Watch how the shaded area grows, f(x) stays the same", 6)[1]).toBe(
      "f(x) stays the same",
    );
    expect(capWords("Look at the price of the phone, iPhone models cost more", 7)[1]).toBe(
      "iPhone models cost more",
    );
  });

  it("hard-cuts a run without any soft break", () => {
    const run = Array.from({ length: 40 }, (_, i) => `word${String(i)}`).join(" ");
    expect(capWords(run, 18).map((p) => p.split(/\s+/).length)).toEqual([18, 18, 4]);
  });
});

describe("sentence gate guard", () => {
  const run = (parts: string[], maxSentences?: number): string[] => {
    const guard = sentenceGateGuard({
      verdict: verdictMatcher("en"),
      ...(maxSentences === undefined ? {} : { maxSentences }),
    });
    const state = guard.start(
      standaloneContext(() => 0, { momentState: "closed", figNumbers: [] }),
    );
    return [...parts.map((p) => state.feed(p).value), state.end().value].flatMap(sentencesOf);
  };

  it("releases a sentence as soon as the next one starts", () => {
    const guard = sentenceGateGuard({ verdict: verdictMatcher("en") });
    const state = guard.start(
      standaloneContext(() => 0, { momentState: "closed", figNumbers: [] }),
    );
    expect(sentencesOf(state.feed("Look at the figure. Then").value)).toEqual([
      "Look at the figure.",
    ]);
  });

  it("drops verdicts, cuts after the question and caps words", () => {
    expect(
      run([
        "Well done, correct. ",
        "Look at the curve. ",
        "What do you think? ",
        "Not to be said.",
      ]),
    ).toEqual(["Look at the curve.", "What do you think?"]);
    const long = Array.from({ length: 30 }, (_, i) => `p${String(i)}`).join(" ");
    for (const s of run([`${long}. `])) expect(s.split(/\s+/).length).toBeLessThanOrEqual(18);
  });
});

describe("matchers and guard", () => {
  it("finds the leftmost phrase of a set", () => {
    const m = createMatcher(["well done", "correct"]);
    expect(m.first("That is correct, yes")).toBeDefined();
    expect(m.first("nothing to see")).toBeUndefined();
  });
  it("falls back to English for unknown languages", () => {
    expect(verdictMatcher("xx").first("That's right!")).toBeDefined();
    expect(verdictMatcher("xx").first("Correct!")).toBeDefined();
  });
  it("matches English verdicts for en and does not flag neutral text", () => {
    expect(verdictMatcher("en").first("Well done, that's right.")).toBeDefined();
    expect(verdictMatcher("en").first("Look at the figure.")).toBeUndefined();
  });
  it("matches Spanish verdicts only for an explicit es fixture", () => {
    expect(verdictMatcher("es").first("¡Muy bien, correcto!")).toBeDefined();
    expect(verdictMatcher("es-MX").first("¡Muy bien!")).toBeDefined();
  });
  it("passes a neutral question and blocks a leaked direction while a prediction is pending", () => {
    const guard = createOutputGuard(() => 0);
    const expected = { kind: "direction", value: "up" } as const;
    const base = { momentState: "awaiting_prediction", expected, figNumbers: [1] } as const;
    expect(
      guard.check({ ...base, text: "What do you think will happen to the sum?" }).verdict,
    ).toBe("pass");
    expect(guard.check({ ...base, text: "The sum rises when you increase n." }).verdict).toBe(
      "block",
    );
    expect(guard.check({ ...base, text: "Fig. 1 shows the curve." }).verdict).toBe("pass");
  });
});
