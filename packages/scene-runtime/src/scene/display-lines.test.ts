import { describe, expect, it } from "vitest";
import { sineSpec, withPrimitives } from "../test-fixtures.js";
import { displayProblems } from "./display.js";

const cable = { type: "segment", id: "cable", on: "ax", from: { x: 1, y: -1 }, to: { x: 5, y: 1 } };
const pointOn = (extra: Record<string, unknown>) => ({
  type: "point",
  id: "p",
  on: "ax",
  at: { x: 4.5, y: 0.75 },
  label: "falls here",
  ...extra,
});
const overLine = (spec: unknown): string[] =>
  displayProblems(spec)
    .filter((p) => p.code === "text_over_line")
    .map((p) => p.message);

describe("text over a line", () => {
  it("flags a point label forced onto a cable", () => {
    const spec = withPrimitives(sineSpec(), cable, pointOn({ anchor: "ne" }));
    expect(overLine(spec)).toEqual(['the text "falls here" sits on a line of cable']);
  });

  it("finds nothing once the automatic label moved off the cable", () => {
    expect(overLine(withPrimitives(sineSpec(), cable, pointOn({})))).toEqual([]);
  });

  it("flags a dashed prediction line through a label", () => {
    const ghost = { type: "prediction-overlay", id: "po", on: "ax", kind: "value", value: 0.76 };
    const spec = withPrimitives(sineSpec(), ghost, pointOn({ anchor: "e" }));
    expect(overLine(spec)).toEqual(['the text "falls here" sits on a line of po']);
  });

  it("leaves the plain sine scene and its haloed readout alone", () => {
    expect(overLine(sineSpec())).toEqual([]);
  });
});
