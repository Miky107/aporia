import { describe, expect, it } from "vitest";
import { apply, compose, cssMatrix, rotateAbout, type Matrix, type Pt } from "./geometry.js";

/** The six numbers of a `matrix(...)` string, as the browser reads them back. */
function parsed(css: string): Matrix {
  const values = /^matrix\(([^)]+)\)$/.exec(css)?.[1]?.split(",").map(Number) ?? [];
  const [a = NaN, b = NaN, c = NaN, d = NaN, e = NaN, f = NaN] = values;
  return [a, b, c, d, e, f];
}

const drift = (m: Matrix, p: Pt): number => {
  const exact = apply(m, p);
  const written = apply(parsed(cssMatrix(m)), p);
  return Math.hypot(written.x - exact.x, written.y - exact.y);
};

describe("cssMatrix", () => {
  it("keeps a part rotated about a pivot on that pivot within 0.01 px", () => {
    const fit: Matrix = [0.85, 0, 0, 0.85, 70.67, 12];
    const pivots: Pt[] = [
      { x: 100, y: 190 },
      { x: 47, y: 57 },
      { x: 612, y: 388 },
    ];
    for (const pivot of pivots)
      for (let deg = -180; deg <= 180; deg += 7) {
        const turn = rotateAbout(pivot, deg);
        const written = apply(parsed(cssMatrix(turn)), pivot);
        expect(Math.hypot(written.x - pivot.x, written.y - pivot.y)).toBeLessThan(0.01);
        expect(drift(compose(fit, turn), pivot)).toBeLessThan(0.01);
      }
  });

  it("keeps the angle of a rotation to well under a hundredth of a degree", () => {
    const [a, b] = parsed(cssMatrix(rotateAbout({ x: 100, y: 190 }, 33)));
    expect(Math.abs((Math.atan2(b, a) * 180) / Math.PI - 33)).toBeLessThan(0.001);
  });

  it("writes a short translation and no negative zero", () => {
    expect(cssMatrix([1, -0, 0, 1, 12.3456, -0.001])).toBe("matrix(1,0,0,1,12.35,0)");
  });
});
