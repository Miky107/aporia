import { expect, it } from "vitest";
import { immutable } from "@aporia/scene-runtime/motion";
import { parsePath, pathString } from "./paths.js";
import { trimPaths } from "./trim.js";

it("clips actual arc length across contours without joining separate boundaries", () => {
  const paths = parsePath("M0 0L100 0 M200 0L300 0");
  expect(pathString(trimPaths(paths, 0.25, 0.75))).toBe("M50,0 L100,0 M200,0 L250,0");
  expect(trimPaths(paths, 0, 1)).toBe(paths);
  expect(trimPaths(paths, 0.5, 0.5)).toEqual([]);
});
it("preserves closed contours and holes when complete, opening only a clipped contour", () => {
  const paths = parsePath("M0 0L10 0L10 10L0 10Z M3 3L3 7L7 7L7 3Z");
  const result = trimPaths(paths, 0, 48 / 56);
  expect(result[0]).toBe(paths[0]);
  expect(result[0]?.closed).toBe(true);
  expect(result[1]?.closed).toBe(false);
  expect(result[1]?.points.at(-1)).toEqual({ x: 7, y: 7 });
});
it("reuses one immutable contour frame through opacity and camera updates", () => {
  const paths = immutable(parsePath("M0 0L100 0"));
  const mid = trimPaths(paths, 0, 0.5);
  expect(trimPaths(paths, 0, 0.5)).toBe(mid);
  expect(trimPaths(paths, 0, 0.75)).not.toBe(mid);
  const mutable = parsePath("M0 0L100 0");
  expect(pathString(trimPaths(mutable, 0, 0.5))).toContain("50,0");
  Object.assign(mutable[0]?.points[1] ?? {}, { x: 200 });
  expect(pathString(trimPaths(mutable, 0, 0.5))).toContain("100,0");
});
