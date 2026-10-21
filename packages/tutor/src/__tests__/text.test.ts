import { describe, expect, it } from "vitest";
import { createMatcher } from "../text/aho-corasick.js";
import { sentenceGateGuard, sentencesOf } from "../text/sentence-guard.js";
import { exceedsWordCap } from "../text/word-cap.js";
import { resolveMarkers } from "../text/fig-markers.js";
import { verdictMatcher } from "../text/lexicon.js";
import { createOutputGuard, standaloneContext } from "../text/output-guard.js";
import { SentenceGate } from "../text/sentence-gate.js";
import { SentenceSplitter, splitSentences } from "../text/sentences.js";

const gate = (lang = "en"): SentenceGate => new SentenceGate({ verdict: verdictMatcher(lang) });

// Over-long Spanish sentences. The old splitter cut each one at word 18 or at a clause comma and re-punctuated the pieces:
// the exact fragments in MUTILATED are what it produced for these inputs (see word-cap.ts).
const DIALECT =
  "En la clase de ayer, el profesor nos explicó que cada pase lo transforma de un dialecto a otro.";
const LEFT_OUT =
  "Cada pase del compilador toma el resultado del anterior, y luego lo reescribe sin cambiar lo que el programa calcula.";
const CLAUSE =
  "Cada pase del compilador reescribe el programa completo y deja el módulo listo sin cambiar lo que hace, abajo ya en operaciones de máquina.";
const MUTILATED = [
  "cada pase lo transforma de un dialecto a. Otro.",
  "sin cambiar lo que el. Programa calcula.",
  "sin cambiar lo que hace. Abajo ya en operaciones de máquina.",
];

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
  it("keeps short sentences whole and counts words at the limit", () => {
    expect(exceedsWordCap("Look at the figure.")).toBe(false);
    expect(exceedsWordCap(Array.from({ length: 18 }, () => "w").join(" "))).toBe(false);
    expect(exceedsWordCap(Array.from({ length: 19 }, () => "w").join(" "))).toBe(true);
  });

  it("reports the over-long Spanish regression sentences", () => {
    for (const s of [DIALECT, LEFT_OUT, CLAUSE]) expect(exceedsWordCap(s)).toBe(true);
  });

  it("honours an explicit limit", () => {
    expect(exceedsWordCap("Mira cómo crece el área sombreada, ¿y si duplicas n?", 6)).toBe(true);
    expect(exceedsWordCap("Mira cómo crece el área", 6)).toBe(false);
  });
});

describe("word cap regression: over-long sentences are released whole", () => {
  const releaseAll = (text: string): { sentences: string[]; verdicts: string[]; value: string } => {
    const guard = sentenceGateGuard({ verdict: verdictMatcher("es") });
    const state = guard.start(
      standaloneContext(() => 0, { momentState: "closed", figNumbers: [] }),
    );
    const parts = [state.feed(`${text} `), state.end()];
    return {
      sentences: parts.flatMap((p) => sentencesOf(p.value)),
      verdicts: parts.map((p) => p.verdict),
      value: parts.map((p) => p.value).join("\n"),
    };
  };

  it("keeps a sentence cut at word 18 whole, with no inserted full stop or capital", () => {
    const out = releaseAll(DIALECT);
    expect(out.sentences).toEqual([DIALECT]);
    expect(out.value).not.toContain(MUTILATED[0]);
  });

  it("keeps a sentence cut inside a clause whole, with its lowercase word", () => {
    const out = releaseAll(LEFT_OUT);
    expect(out.sentences).toEqual([LEFT_OUT]);
    expect(out.value).not.toContain(MUTILATED[1]);
  });

  it("keeps a sentence cut at a clause comma whole, with the comma", () => {
    const out = releaseAll(CLAUSE);
    expect(out.sentences).toEqual([CLAUSE]);
    expect(out.value).not.toContain(MUTILATED[2]);
  });

  it("flags over-long sentences with word_cap and never rewrites them", () => {
    const guard = sentenceGateGuard({ verdict: verdictMatcher("es") });
    const state = guard.start(
      standaloneContext(() => 0, { momentState: "closed", figNumbers: [] }),
    );
    const released = state.feed(`${DIALECT} ${CLAUSE} `);
    expect(released).toMatchObject({ verdict: "flag", reasons: ["word_cap"] });
    expect(sentencesOf(released.value)).toEqual([DIALECT, CLAUSE]);
  });

  it("keeps a run without any punctuation as one sentence, untouched", () => {
    const run = Array.from({ length: 40 }, (_, i) => `word${String(i)}`).join(" ");
    expect(releaseAll(`${run}.`).sentences).toEqual([`${run}.`]);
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

  it("drops verdicts and cuts after the question", () => {
    expect(
      run([
        "Well done, correct. ",
        "Look at the curve. ",
        "What do you think? ",
        "Not to be said.",
      ]),
    ).toEqual(["Look at the curve.", "What do you think?"]);
  });

  it("releases an over-long sentence exactly as written", () => {
    const long = Array.from({ length: 30 }, (_, i) => `p${String(i)}`).join(" ");
    expect(run([`${long}. `])).toEqual([`${long}.`]);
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
