import { Vector3 } from "three";
import { expect, test } from "vitest";
import { Space3dLimitError } from "../scene/limits.js";
import { SCOPE, SPEC, boxes } from "../test-fixtures.js";
import { toIsoSvg } from "./iso-svg.js";
import { depthOf, hull, project, round } from "./iso-math.js";

test("the isometric view is one SVG document sized as asked", () => {
  const svg = toIsoSvg(SPEC, SCOPE, 300, 200);
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"')).toBe(
    true,
  );
  expect(svg).toContain("<polygon");
  expect(svg).toContain("<text");
});

test("the same input gives the same markup", () => {
  expect(toIsoSvg(SPEC, SCOPE, 300, 200)).toBe(toIsoSvg(SPEC, SCOPE, 300, 200));
});

test("an empty spec gives a zero box with the margin", () => {
  expect(toIsoSvg({}, {}, 10, 10)).toContain('viewBox="-8 -8 16 16"');
});

test("an over-budget spec is refused", () => {
  expect(() => toIsoSvg(boxes(401), {}, 10, 10)).toThrow(Space3dLimitError);
});

test("iso projection maps the axes and depth as documented", () => {
  const p = project(new Vector3(1, 0, 0));
  expect(p.x).toBeCloseTo(Math.cos(Math.PI / 6));
  expect(p.y).toBeCloseTo(0.5);
  expect(depthOf(new Vector3(1, 2, 3))).toBe(6);
});

test("the hull keeps the outer corners only", () => {
  const corners = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
    { x: 0.5, y: 0.5 },
  ];
  expect(hull(corners)).toHaveLength(4);
  expect(
    hull([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]),
  ).toHaveLength(2);
});

test("numbers are rounded to two decimals for the markup", () => {
  expect(round(1.234)).toBe("1.23");
  expect(round(2)).toBe("2");
});
