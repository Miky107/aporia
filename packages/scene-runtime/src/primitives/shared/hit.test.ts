import { describe, expect, it } from "vitest";
import { boxHitsStroke, strokesOf } from "./hit.js";

const box = { left: 10, top: 10, right: 20, bottom: 20 };

describe("boxHitsStroke", () => {
  it("sees a stroke that crosses the box, ends in it, or misses it", () => {
    expect(
      boxHitsStroke(box, [
        { x: 0, y: 15 },
        { x: 30, y: 15 },
      ]),
    ).toBe(true);
    expect(
      boxHitsStroke(box, [
        { x: 15, y: 15 },
        { x: 40, y: 40 },
      ]),
    ).toBe(true);
    expect(
      boxHitsStroke(box, [
        { x: 0, y: 0 },
        { x: 30, y: 5 },
      ]),
    ).toBe(false);
    expect(
      boxHitsStroke(box, [
        { x: 0, y: 0 },
        { x: 30, y: 30 },
      ]),
    ).toBe(true);
  });

  it("splits a polyline into strokes, skipping gaps", () => {
    const strokes = strokesOf([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: Number.NaN, y: 2 },
      { x: 3, y: 3 },
    ]);
    expect(strokes).toHaveLength(1);
  });
});
