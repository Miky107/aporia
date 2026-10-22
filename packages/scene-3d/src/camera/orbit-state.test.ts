import { expect, test } from "vitest";
import { fitView, orbitFrom, orbitPosition, rotateOrbit, zoomOrbit } from "./orbit-state.js";

const POLE_MARGIN = 0.05;

test("orbitFrom and orbitPosition round-trip a camera position", () => {
  const state = orbitFrom([4, 3, 5], [0, 0, 0]);
  const [x, y, z] = orbitPosition(state);
  expect(x).toBeCloseTo(4);
  expect(y).toBeCloseTo(3);
  expect(z).toBeCloseTo(5);
  expect(state.radius).toBeCloseTo(Math.hypot(4, 3, 5));
});

test("orbitFrom keeps a camera straight above or below the target off the pole", () => {
  expect(orbitFrom([0, 2, 0], [0, 0, 0]).phi).toBeCloseTo(POLE_MARGIN);
  expect(orbitFrom([0, -2, 0], [0, 0, 0]).phi).toBeCloseTo(Math.PI - POLE_MARGIN);
});

test("a camera on its target still has a positive radius", () => {
  expect(orbitFrom([1, 1, 1], [1, 1, 1]).radius).toBe(1e-3);
});

test("rotateOrbit turns the camera and never crosses the pole", () => {
  const state = orbitFrom([4, 3, 5], [0, 0, 0]);
  expect(rotateOrbit(state, 0.5, 0).theta).toBeCloseTo(state.theta + 0.5);
  expect(rotateOrbit(state, 0, 10).phi).toBeCloseTo(Math.PI - POLE_MARGIN);
  expect(rotateOrbit(state, 0, -10).phi).toBeCloseTo(POLE_MARGIN);
});

test("zoomOrbit scales the radius and clamps it to the bounds fixed at the start", () => {
  const state = orbitFrom([4, 3, 5], [0, 0, 0]);
  expect(zoomOrbit(state, 0.5).radius).toBeCloseTo(state.radius * 0.5);
  expect(zoomOrbit(state, 1e-6).radius).toBeCloseTo(state.minRadius);
  expect(zoomOrbit(state, 1e6).radius).toBeCloseTo(state.maxRadius);
});

test("fitView looks at the centre from a distance that frames the radius", () => {
  const view = fitView([0, 0, 0], 1, 45);
  expect(view.target).toEqual([0, 0, 0]);
  expect(Math.hypot(...view.position)).toBeCloseTo((1 / Math.sin(Math.PI / 8)) * 1.15);
});

test("fitView treats a tiny radius as half a unit", () => {
  const tiny = fitView([0, 0, 0], 0.1, 45);
  const half = fitView([0, 0, 0], 0.5, 45);
  expect(Math.hypot(...tiny.position)).toBeCloseTo(Math.hypot(...half.position));
});
