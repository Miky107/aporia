import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from "three";
import type { GeometryMap } from "../scene/types.js";
import { sphereRings, TESSELLATION } from "./tessellation.js";

/** Lengths are clamped to a tiny positive value so a zero from an expression never yields NaN normals. */
export const positive = (v: number): number => Math.max(1e-4, Math.abs(v));

export const boxGeometry = (g: GeometryMap["box"]): BufferGeometry =>
  new BoxGeometry(positive(g.size[0]), positive(g.size[1]), positive(g.size[2]));

export const sphereGeometry = (g: GeometryMap["sphere"]): BufferGeometry =>
  new SphereGeometry(positive(g.radius), g.segments, sphereRings(g.segments));

export const cylinderGeometry = (g: GeometryMap["cylinder"]): BufferGeometry =>
  new CylinderGeometry(
    Math.abs(g.radiusTop),
    Math.abs(g.radiusBottom),
    positive(g.height),
    g.segments,
  );

export const coneGeometry = (g: GeometryMap["cone"]): BufferGeometry =>
  new ConeGeometry(positive(g.radius), positive(g.height), g.segments);

export const torusGeometry = (g: GeometryMap["torus"]): BufferGeometry =>
  new TorusGeometry(
    positive(g.radius),
    positive(g.tube),
    TESSELLATION.torusRadial,
    TESSELLATION.torusTubular,
  );

export const planeGeometry = (g: GeometryMap["plane"]): BufferGeometry =>
  new PlaneGeometry(positive(g.size[0]), positive(g.size[1]));

/** Outline in the local XY plane extruded along +Z, without bevels (crisp technical look). */
export function extrudeGeometry(g: GeometryMap["extrude"]): BufferGeometry {
  if (g.outline.length < 3) return new BufferGeometry();
  const shape = new Shape(g.outline.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(shape, { depth: positive(g.depth), bevelEnabled: false, steps: 1 });
}

/** Profile `[radius, y]` turned about Y. */
export function latheGeometry(g: GeometryMap["lathe"]): BufferGeometry {
  if (g.profile.length < 2) return new BufferGeometry();
  return new LatheGeometry(
    g.profile.map(([r, y]) => new Vector2(Math.abs(r), y)),
    g.segments,
  );
}

/** Grid index triangles for an (n+1)² vertex grid. */
export function gridIndices(segments: number): number[] {
  const row = segments + 1;
  const cells = Array.from(
    { length: segments * segments },
    (_, k) => [k % segments, Math.floor(k / segments)] as const,
  );
  return cells.flatMap(([i, j]) => {
    const a = j * row + i;
    return [a, a + row, a + 1, a + 1, a + row, a + row + 1];
  });
}

/** `z = f(x, y)` drawn with the height on Y and the grid's y along -Z (right-handed). */
export function surfaceGeometry(g: GeometryMap["surface"]): BufferGeometry {
  const row = g.segments + 1;
  const coords = g.points
    ? g.points.flatMap((p) => [...p])
    : g.heights.flatMap((h, k) => {
        const x = g.xRange[0] + ((g.xRange[1] - g.xRange[0]) * (k % row)) / g.segments;
        const y = g.yRange[0] + ((g.yRange[1] - g.yRange[0]) * Math.floor(k / row)) / g.segments;
        return [x, h, -y];
      });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(coords, 3));
  geometry.setIndex(gridIndices(g.segments));
  geometry.computeVertexNormals();
  return geometry;
}
