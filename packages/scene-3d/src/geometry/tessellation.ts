import type { ShapeName } from "../scene/spec.js";
import type { GeometryOf } from "../scene/types.js";

/** Fixed tessellation choices shared by the builders and the vertex estimate, so the limit is exact and predictable. */
export const TESSELLATION = {
  torusRadial: 24,
  torusTubular: 64,
  arrowSegments: 16,
  tubeRadial: 12,
  tubeMin: 16,
  tubeMax: 512,
  tubePerPoint: 8,
  atomSegments: 20,
  bondSegments: 10,
} as const;

export const sphereRings = (segments: number): number =>
  Math.max(6, Math.round((segments * 3) / 4));

/** Tubular segments along a polyline path. */
export const tubeSegments = (points: number): number =>
  Math.min(
    TESSELLATION.tubeMax,
    Math.max(TESSELLATION.tubeMin, points * TESSELLATION.tubePerPoint),
  );

const sphereVertices = (segments: number): number => (segments + 1) * (sphereRings(segments) + 1);
/** Closed cylinder: side grid plus two fan caps (centre per segment + rim). */
const cylinderVertices = (segments: number): number => (segments + 1) * 2 + 2 * (2 * segments + 1);
const openCylinderVertices = (segments: number): number => (segments + 1) * 2;
const tubeVertices = (tubular: number): number => (tubular + 1) * (TESSELLATION.tubeRadial + 1);

type Estimator<S extends ShapeName> = (g: GeometryOf<S>) => number;

/** Vertices each shape generates, as three.js builds them. */
export const VERTEX_ESTIMATE: { readonly [S in ShapeName]: Estimator<S> } = {
  box: () => 24,
  sphere: (g) => sphereVertices(g.segments),
  cylinder: (g) => cylinderVertices(g.segments),
  cone: (g) => cylinderVertices(g.segments),
  torus: () => (TESSELLATION.torusRadial + 1) * (TESSELLATION.torusTubular + 1),
  plane: () => 4,
  arrow: () => 2 * cylinderVertices(TESSELLATION.arrowSegments),
  line: (g) => g.points.length,
  points: (g) => g.points.length,
  tube: (g) => (g.path.length < 2 ? 0 : tubeVertices(tubeSegments(g.path.length))),
  extrude: (g) => (g.outline.length < 3 ? 0 : 12 * g.outline.length),
  lathe: (g) => (g.segments + 1) * g.profile.length,
  surface: (g) => (g.segments + 1) ** 2,
  parametric: (g) => (g.radius > 0 ? tubeVertices(g.points.length) : g.points.length),
  molecule: (g) =>
    g.atoms.length * sphereVertices(TESSELLATION.atomSegments) +
    g.bonds.reduce(
      (sum, [, , order]) => sum + order * 2 * openCylinderVertices(TESSELLATION.bondSegments),
      0,
    ),
  label: () => 4,
  group: () => 0,
};

/** O(1) for most shapes, O(bonds) for molecules. */
export function estimateVertices<S extends ShapeName>(shape: S, geometry: GeometryOf<S>): number {
  return (VERTEX_ESTIMATE[shape] as Estimator<S>)(geometry);
}
