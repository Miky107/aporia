import {
  tween,
  parallel,
  sequence,
  stagger,
  wait,
  keyframes,
  samplePath,
  type MotionPlan,
  type MotionValue,
} from "@aporia/scene-runtime/motion";
import type { Subpath } from "./geometry/paths.js";
import { correspond } from "./geometry/paths.js";

export const fadeIn = (target: string, duration = 500): MotionPlan =>
  tween({ target, property: "opacity", from: 0, to: 1, duration });
export const fadeOut = (target: string, duration = 500): MotionPlan =>
  tween({ target, property: "opacity", to: 0, duration });
export const grow = (target: string, duration = 500): MotionPlan =>
  tween({ target, property: "growth", from: 0, to: 1, duration });
export const indicate = (target: string, duration = 700): MotionPlan =>
  tween({ target, property: "emphasis", from: 0, to: 1, duration, easing: "thereAndBack" });
export const draw = (target: string, duration = 700): MotionPlan =>
  parallel(
    tween({ target, property: "draw", from: 0, to: 1, duration: duration * 0.65 }),
    sequence(
      wait(duration * 0.65),
      tween({ target, property: "fillProgress", from: 0, to: 1, duration: duration * 0.35 }),
    ),
  );
export const erase = (target: string, duration = 700): MotionPlan =>
  parallel(
    tween({ target, property: "draw", to: 0, duration }),
    tween({ target, property: "fillProgress", to: 0, duration: duration * 0.2 }),
  );
export const writeParts = (
  target: string,
  parts: readonly string[],
  duration = 1000,
): MotionPlan => {
  if (!parts.length) return fadeIn(target, duration);
  const step = duration / (parts.length + 2);
  return stagger(step, ...parts.map((part) => fadeIn(`${target}.${part}`, step * 3)));
};
export function followPath(
  target: string,
  path: readonly (readonly number[])[],
  duration = 1000,
  property?: "position" | "value",
): MotionPlan {
  const points = samplePath(path, Math.min(256, Math.max(2, path.length * 4)));
  if (property) return keyframes({ target, property, duration, easing: "linear", values: points });
  const axes = ["x", "y", "z"].slice(0, points[0]?.length ?? 0);
  return parallel(
    ...axes.map((property, i) =>
      keyframes({
        target,
        property,
        duration,
        easing: "linear",
        values: points.map((p) => p[i] ?? 0),
      }),
    ),
  );
}
export function morphPath(
  target: string,
  from: readonly Subpath[],
  to: readonly Subpath[],
  duration = 1000,
): MotionPlan {
  const matching = correspond(from, to);
  return tween({ target, property: "paths", from: matching.from, to: matching.to, duration });
}
export function applyMatrix(
  target: string,
  matrix: readonly number[],
  duration = 1000,
): MotionPlan {
  if (matrix.length !== 4 && matrix.length !== 6)
    throw new Error("2D linear map needs four or six coordinates");
  const to: MotionValue =
    matrix.length === 4
      ? [matrix[0] ?? 1, matrix[2] ?? 0, matrix[1] ?? 0, matrix[3] ?? 1, 0, 0]
      : matrix;
  return tween({
    target,
    property: "affine",
    from: [1, 0, 0, 1, 0, 0],
    to,
    duration,
    easing: "linear",
  });
}

export const replace = (from: string, to: string, duration = 700): MotionPlan =>
  parallel(
    fadeOut(from, duration * 0.45),
    sequence(wait(duration * 0.55), fadeIn(to, duration * 0.45)),
  );
/** A moving segment belongs on an explicit related copy, preserving the original path. */
export const passingFlash = (target: string, duration = 800): MotionPlan =>
  parallel(
    tween({ target, property: "trimEnd", from: 0, to: 1, duration: duration * 0.8 }),
    sequence(
      wait(duration * 0.2),
      tween({ target, property: "trimStart", from: 0, to: 1, duration: duration * 0.8 }),
    ),
  );
export function revealSubsets(targets: readonly string[], duration = 1000): MotionPlan {
  const step = duration / Math.max(1, targets.length);
  return stagger(step, ...targets.map((id) => fadeIn(id, step)));
}
