import { describe, expect, it } from "vitest";
import {
  createHarness,
  interpretationOf,
  momentOf,
  planOf,
  type Harness,
  type TurnOutcome,
} from "../testing/index.js";
import { figureRefMatcher, isFigureQuestion, referencesFigure } from "../text/figure-refs.js";

const deltas = (o: TurnOutcome): string[] =>
  o.events.filter((e) => e.event === "tutor.delta").map((e) => (e.data as { text: string }).text);
const planSaying = (say: string[], over: object = {}): { json: unknown } => ({
  json: { ...planOf(over), say },
});

describe("figure-reference lexicon", () => {
  it("matches English phrases that point at a figure, whole words only", () => {
    expect(referencesFigure("What do the strips show?", "en")).toBe(true);
    expect(referencesFigure("Look at the figure.", "en")).toBe(true);
    expect(referencesFigure("It is in front of you.", "en")).toBe(true);
    expect(referencesFigure("What do you think will happen?", "en")).toBe(false);
    expect(referencesFigure("The stripper runs fast.", "en")).toBe(false);
  });

  it("matches Spanish phrases and falls back to English for unknown languages", () => {
    expect(referencesFigure("¿Qué muestran las tiras?", "es")).toBe(true);
    expect(referencesFigure("Observa la figura con calma.", "es")).toBe(true);
    expect(referencesFigure("¿Qué crees que pasará?", "es")).toBe(false);
    expect(referencesFigure("What do the strips show?", "fr")).toBe(true);
    expect(figureRefMatcher("es-MX")).toBe(figureRefMatcher("es"));
  });

  it("does not treat direction words as figure references", () => {
    expect(referencesFigure("La curva sube hacia arriba.", "es")).toBe(false);
    expect(referencesFigure("The value is above zero.", "en")).toBe(false);
  });

  it("flags only questions that point at a figure", () => {
    expect(isFigureQuestion("What do the strips show?", "en")).toBe(true);
    expect(isFigureQuestion("The strips show the area.", "en")).toBe(false);
    expect(isFigureQuestion("What do you think will happen?", "en")).toBe(false);
  });
});

describe("figure-reference gate in the speaker (ADR-039 section 2)", () => {
  const withHarness = (h: Partial<Parameters<typeof createHarness>[0]>, say: string[]): Harness =>
    createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planSaying(say)],
      },
      ...h,
    });

  it("drops a question about a figure that is neither on screen nor created this turn", async () => {
    const h = withHarness({}, ["Think about the area first.", "What do the strips show?"]);
    expect(deltas(await h.turn("What is an integral?"))).toEqual(["Think about the area first."]);
  });

  it("keeps the same question when the anchor figure is on screen", async () => {
    const anchor = momentOf();
    const h = withHarness({ anchor, state: { activeMomentId: anchor.id } }, [
      "Think about the area first.",
      "What do the strips show?",
    ]);
    expect(deltas(await h.turn("What is an integral?"))).toEqual([
      "Think about the area first.",
      "What do the strips show?",
    ]);
  });

  it("keeps a question that does not point at a figure when nothing is on screen", async () => {
    const h = withHarness({}, ["What do you think will happen as the rectangles narrow?"]);
    expect(deltas(await h.turn("What is an integral?"))).toEqual([
      "What do you think will happen as the rectangles narrow?",
    ]);
  });

  it("drops a Spanish question about a figure when no figure exists", async () => {
    const h = withHarness({ lang: "es" }, [
      "Piensa en el área primero.",
      "¿Qué muestran las tiras?",
    ]);
    expect(deltas(await h.turn("¿Qué es una integral?"))).toEqual(["Piensa en el área primero."]);
  });
});
