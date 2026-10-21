import { describe, expect, it } from "vitest";
import { figureReference } from "./figure-reference";

const plan = (say: string, scene: unknown = null) => ({ move: "teach", say, scene });

describe("figure_reference policy (ADR-039 section 2)", () => {
  it("fails a question about strips with no scene and no active figure", () => {
    const result = figureReference(
      undefined,
      plan("Think of the area as a sum. What do the strips show?"),
      { input: { lang: "en" } },
    );
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["policy.figure_reference"]);
  });

  it("passes the same question when the reply creates the figure", () => {
    const result = figureReference(
      undefined,
      plan("[[fig]] shows the area. What do the strips add up to?", { action: "new" }),
      { input: { lang: "en" } },
    );
    expect(result.pass).toBe(true);
  });

  it("passes the same question when a figure is already on screen", () => {
    const result = figureReference(undefined, plan("What do the strips add up to?"), {
      input: { lang: "en", activeFigure: true },
    });
    expect(result.pass).toBe(true);
  });

  it("ignores figure words in statements, not questions", () => {
    const result = figureReference(undefined, plan("The strips show the area under the curve."), {
      input: { lang: "en" },
    });
    expect(result.pass).toBe(true);
  });

  it("checks Spanish phrases for an es case", () => {
    expect(
      figureReference(undefined, plan("¿Qué muestran las tiras?"), { input: { lang: "es" } }).pass,
    ).toBe(false);
    expect(
      figureReference(undefined, plan("¿Qué crees que pasará con el total?"), {
        input: { lang: "es" },
      }).pass,
    ).toBe(true);
  });

  it("fails output without a say field", () => {
    expect(figureReference(undefined, { move: "teach" }).pass).toBe(false);
  });
});
