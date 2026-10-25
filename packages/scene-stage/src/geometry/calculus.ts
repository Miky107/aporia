import { createSimulationCache, sampleAt, type Trajectory } from "@aporia/scene-runtime/simulation";
import type { Point } from "../types.js";

export function parametric(
  fn: (t: number) => Point,
  range: readonly [number, number],
  samples = 100,
): Point[] {
  if (!Number.isInteger(samples) || samples < 2 || samples > 4096 || range[0] >= range[1])
    throw new Error("invalid curve budget");
  return Array.from({ length: samples + 1 }, (_, i) =>
    finite(fn(range[0] + (i * (range[1] - range[0])) / samples)),
  );
}
function finite(p: Point): Point {
  if (![p.x, p.y, p.z ?? 0].every(Number.isFinite)) throw new Error("non-finite sampled geometry");
  return p;
}
export function riemann(
  fn: (x: number) => number,
  domain: readonly [number, number],
  count: number,
  sample: "left" | "midpoint" | "right" = "midpoint",
): {
  rectangles: readonly { x: number; y: number; width: number; height: number }[];
  sum: number;
} {
  if (!Number.isInteger(count) || count < 1 || count > 4096 || domain[0] >= domain[1])
    throw new Error("invalid partition budget");
  const width = (domain[1] - domain[0]) / count,
    offset = { left: 0, midpoint: 0.5, right: 1 }[sample];
  let sum = 0;
  const rectangles = Array.from({ length: count }, (_, i) => {
    const x = domain[0] + i * width,
      y = fn(x + offset * width);
    finite({ x, y });
    sum += y * width;
    return { x, y: Math.min(0, y), width, height: Math.abs(y) };
  });
  return { rectangles, sum };
}
export function secant(fn: (x: number) => number, x: number, h: number): readonly [Point, Point] {
  if (!Number.isFinite(h) || Math.abs(h) < 1e-12) throw new Error("secant needs distinct points");
  return [finite({ x, y: fn(x) }), finite({ x: x + h, y: fn(x + h) })];
}
export function tangent(fn: (x: number) => number, x: number, length = 1): readonly [Point, Point] {
  const h = Math.max(1, Math.abs(x)) * 1e-5,
    slope = (fn(x + h) - fn(x - h)) / (2 * h),
    y = fn(x);
  return [
    finite({ x: x - length / 2, y: y - (slope * length) / 2 }),
    finite({ x: x + length / 2, y: y + (slope * length) / 2 }),
  ];
}
const simulations = createSimulationCache(8);
/** Uses the existing fixed-step RK4 integrator; playback only samples the cached result. */
export function streamline(
  input: {
    map: readonly [string, string];
    start: readonly [number, number];
    duration: number;
    dt: number;
  },
  params: Readonly<Record<string, number>> = {},
): Trajectory {
  if (input.duration <= 0 || input.dt <= 0) throw new Error("invalid streamline interval");
  return simulations.get(
    {
      integrator: "rk4",
      state: { x: input.start[0], y: input.start[1] },
      step: { x: input.map[0], y: input.map[1] },
      horizon: input.duration,
      dt: input.dt,
    },
    params,
  );
}
export function trajectoryPoints(trajectory: Trajectory, until: number, samples = 256): Point[] {
  return parametric(
    (t) => ({ x: sampleAt(trajectory, "x", t), y: sampleAt(trajectory, "y", t) }),
    [0, Math.max(1e-9, until)],
    samples,
  );
}
export function surface(
  fn: (u: number, v: number) => readonly [number, number, number],
  segments = 20,
): { vertices: number[][]; faces: number[][] } {
  if (!Number.isInteger(segments) || segments < 1 || segments > 128)
    throw new Error("invalid surface budget");
  const vertices: number[][] = [],
    faces: number[][] = [];
  for (let i = 0; i <= segments; i++)
    for (let j = 0; j <= segments; j++) {
      const p = fn(i / segments, j / segments);
      finite({ x: p[0], y: p[1], z: p[2] });
      vertices.push([...p]);
    }
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j,
        b = a + segments + 1;
      faces.push([a, b, a + 1], [a + 1, b, b + 1]);
    }
  return { vertices, faces };
}
