import {
  evalInt,
  evalNum,
  evalVec2,
  evalVec2List,
  evalVec3,
  evalVec3List,
  runSource,
  type EvalCtx,
  type IntBounds,
  type V2,
  type V3,
} from "../expr/evaluate.js";
import type { BondTriple, AnyGeometry, GeometryMap } from "./types.js";
import type { Num, ShapeName, Space3dObject } from "./spec.js";

type FieldResolver<S extends ShapeName> = (
  o: Space3dObject,
  ctx: EvalCtx,
  path: string,
) => GeometryMap[S];

/** Sampling bounds: fallback when the spec omits the field, then the clamp range. They keep generated vertices predictable (see limits.ts). */
export const SAMPLING = {
  sphere: { fallback: 32, range: [8, 64] },
  round: { fallback: 32, range: [6, 64] },
  lathe: { fallback: 32, range: [6, 96] },
  surface: { fallback: 40, range: [2, 120] },
  parametric: { fallback: 160, range: [2, 2000] },
} as const satisfies Readonly<Record<string, IntBounds>>;

const at = (path: string, key: string): string => `${path}.${key}`;
const lerp = (range: V2, k: number): number => range[0] + (range[1] - range[0]) * k;

/** A function field (`z`, `r[i]`) evaluated under its grid or curve locals; a literal number is constant. */
const evalFn = (
  raw: Num,
  ctx: EvalCtx,
  locals: Readonly<Record<string, number>>,
  path: string,
): number => (typeof raw === "number" ? raw : runSource(raw, { scope: ctx.scope, locals }, path));

/** O((segments + 1)²) Heights on the grid nodes, with `x` and `y` as locals. */
function surfaceFields(o: Space3dObject, ctx: EvalCtx, path: string): GeometryMap["surface"] {
  const xRange = evalVec2(o.xRange, [-2, 2], ctx, at(path, "xRange"));
  const yRange = evalVec2(o.yRange, [-2, 2], ctx, at(path, "yRange"));
  const segments = evalInt(o.resolution, SAMPLING.surface, ctx, at(path, "resolution"));
  if (o.r) return surfaceMap(o, ctx, path, segments);
  const side = segments + 1;
  const heights = Array.from({ length: side * side }, (_, k) =>
    evalFn(
      o.z ?? "0",
      ctx,
      { x: lerp(xRange, (k % side) / segments), y: lerp(yRange, Math.floor(k / side) / segments) },
      at(path, "z"),
    ),
  );
  return { xRange, yRange, segments, heights };
}
/** O(grid vertices) Full Cartesian parameterization, sharing the bounded surface grid. */
function surfaceMap(
  o: Space3dObject,
  ctx: EvalCtx,
  path: string,
  segments: number,
): GeometryMap["surface"] {
  if (o.z !== undefined) throw new Error(`${path}: surface uses either z(x,y) or r(u,v)`);
  const uRange = evalVec2(o.uRange, [0, 2 * Math.PI], ctx, at(path, "uRange")),
    vRange = evalVec2(o.vRange, [0, Math.PI], ctx, at(path, "vRange")),
    side = segments + 1;
  const points = Array.from({ length: side * side }, (_, k) => {
    const locals = {
      u: lerp(uRange, (k % side) / segments),
      v: lerp(vRange, Math.floor(k / side) / segments),
    };
    return (o.r ?? []).map((expr, i) =>
      evalFn(expr, ctx, locals, at(path, `r[${String(i)}]`)),
    ) as unknown as V3;
  });
  return { segments, xRange: uRange, yRange: vRange, heights: [], points };
}

/** O(samples) A parametric curve `r(t)` sampled over `tRange`, with `t` as the local. */
function parametricFields(o: Space3dObject, ctx: EvalCtx, path: string): GeometryMap["parametric"] {
  const [t0, t1] = evalVec2(o.tRange, [0, 2 * Math.PI], ctx, at(path, "tRange"));
  const samples = evalInt(o.samples, SAMPLING.parametric, ctx, at(path, "samples"));
  const [rx = "0", ry = "0", rz = "0"] = o.r ?? [];
  const points = Array.from({ length: samples }, (_, k): V3 => {
    const locals = { t: t0 + ((t1 - t0) * k) / (samples - 1) };
    return [
      evalFn(rx, ctx, locals, at(path, "r[0]")),
      evalFn(ry, ctx, locals, at(path, "r[1]")),
      evalFn(rz, ctx, locals, at(path, "r[2]")),
    ];
  });
  return { points, radius: evalNum(o.radius, 0, ctx, at(path, "radius")) };
}

const validBond = (i: number, j: number, atoms: number): boolean =>
  i !== j && i >= 0 && j >= 0 && i < atoms && j < atoms;

/** O(bonds) Atoms with their positions; bonds with bad indices are dropped and orders clamped to 1..3. */
function moleculeFields(o: Space3dObject, ctx: EvalCtx, path: string): GeometryMap["molecule"] {
  const atoms = (o.atoms ?? []).map((a, i) => ({
    el: a.el,
    pos: evalVec3(a.pos, [0, 0, 0], ctx, `${path}.atoms[${String(i)}].pos`),
  }));
  const bonds = (o.bonds ?? []).flatMap(([i = -1, j = -1, order = 1]): BondTriple[] =>
    validBond(i, j, atoms.length) ? [[i, j, Math.min(3, Math.max(1, Math.round(order)))]] : [],
  );
  return { atoms, bonds };
}

/** One resolver per shape: raw spec fields become numbers. A declarative table, so no shape switch lives anywhere else. */
const GEOMETRY_FIELDS: { readonly [S in ShapeName]: FieldResolver<S> } = {
  box: (o, c, p) => ({ size: evalVec3(o.size, [1, 1, 1], c, at(p, "size")) }),
  sphere: (o, c, p) => ({
    radius: evalNum(o.radius, 0.5, c, at(p, "radius")),
    segments: evalInt(o.segments, SAMPLING.sphere, c, at(p, "segments")),
  }),
  cylinder: (o, c, p) => {
    const radius = evalNum(o.radius, 0.5, c, at(p, "radius"));
    return {
      radiusBottom: radius,
      radiusTop: evalNum(o.radiusTop, radius, c, at(p, "radiusTop")),
      height: evalNum(o.height, 1, c, at(p, "height")),
      segments: evalInt(o.segments, SAMPLING.round, c, at(p, "segments")),
    };
  },
  cone: (o, c, p) => ({
    radius: evalNum(o.radius, 0.5, c, at(p, "radius")),
    height: evalNum(o.height, 1, c, at(p, "height")),
    segments: evalInt(o.segments, SAMPLING.round, c, at(p, "segments")),
  }),
  torus: (o, c, p) => ({
    radius: evalNum(o.radius, 1, c, at(p, "radius")),
    tube: evalNum(o.tube, 0.25, c, at(p, "tube")),
  }),
  plane: (o, c, p) => ({ size: evalVec2(o.size, [1, 1], c, at(p, "size")) }),
  arrow: (o, c, p) => ({
    from: evalVec3(o.from, [0, 0, 0], c, at(p, "from")),
    to: evalVec3(o.to, [0, 1, 0], c, at(p, "to")),
    radius: evalNum(o.radius, 0.03, c, at(p, "radius")),
  }),
  line: (o, c, p) => ({ points: evalVec3List(o.path, c, at(p, "path")) }),
  points: (o, c, p) => ({ points: evalVec3List(o.path, c, at(p, "path")) }),
  tube: (o, c, p) => ({
    path: evalVec3List(o.path, c, at(p, "path")),
    radius: evalNum(o.radius, 0.05, c, at(p, "radius")),
  }),
  extrude: (o, c, p) => ({
    outline: evalVec2List(o.outline, c, at(p, "outline")),
    depth: evalNum(o.depth, 0.2, c, at(p, "depth")),
  }),
  lathe: (o, c, p) => ({
    profile: evalVec2List(o.profile, c, at(p, "profile")),
    segments: evalInt(o.segments, SAMPLING.lathe, c, at(p, "segments")),
  }),
  surface: surfaceFields,
  parametric: parametricFields,
  molecule: moleculeFields,
  label: (o) => ({ text: o.text ?? o.label ?? "" }),
  group: () => ({}),
};

/** O(fields) Resolves the geometry of one object (not its children). */
export function resolveGeometry(object: Space3dObject, ctx: EvalCtx, path: string): AnyGeometry {
  return GEOMETRY_FIELDS[object.shape](object, ctx, path);
}
