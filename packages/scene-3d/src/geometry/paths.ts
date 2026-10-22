import {
  BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  Mesh,
  Points,
  Quaternion,
  TubeGeometry,
  Vector3,
  type Object3D,
} from "three";
import type { V3 } from "../expr/evaluate.js";
import type { MaterialKit } from "../render/materials.js";
import type { GeometryMap } from "../scene/types.js";
import { positive } from "./solids.js";
import { TESSELLATION, tubeSegments } from "./tessellation.js";

const UP = new Vector3(0, 1, 0);
const vec = (p: V3): Vector3 => new Vector3(p[0], p[1], p[2]);

/** Size of a point marker in world units; pick.ts uses the same radius as its tolerance. */
export const POINT_SIZE = 0.08;

/** Rotation taking +Y to a direction. */
export const alignY = (direction: Vector3): Quaternion =>
  new Quaternion().setFromUnitVectors(UP, direction.clone().normalize());

/** Head length and radius scale with the shaft but stay readable on short arrows. */
export function arrowProportions(
  length: number,
  radius: number,
): { head: number; headRadius: number } {
  const head = Math.min(length * 0.35, Math.max(radius * 5, length * 0.18));
  return { head, headRadius: radius * 2.6 };
}

/** Shaft + cone head from `from` to `to`; an empty group for a zero-length arrow. */
export function buildArrow(g: GeometryMap["arrow"], kit: MaterialKit): Object3D {
  const group = new Group();
  const from = vec(g.from);
  const delta = vec(g.to).sub(from);
  const length = delta.length();
  if (length < 1e-6) return group;
  const radius = positive(g.radius);
  const { head, headRadius } = arrowProportions(length, radius);
  const shaft = new Mesh(
    new CylinderGeometry(radius, radius, length - head, TESSELLATION.arrowSegments),
    kit.surface(),
  );
  shaft.position.set(0, (length - head) / 2, 0);
  const tip = new Mesh(
    new ConeGeometry(headRadius, head, TESSELLATION.arrowSegments),
    kit.surface(),
  );
  tip.position.set(0, length - head / 2, 0);
  group.add(shaft, tip);
  group.position.copy(from);
  group.quaternion.copy(alignY(delta));
  return group;
}

/** Plain position buffer from points. */
export function pointsGeometry(points: readonly V3[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      points.flatMap((p) => [...p]),
      3,
    ),
  );
  return geometry;
}

/** A polyline. Ghost lines are dashed, which needs the line distances. */
export function buildLine(g: GeometryMap["line"], kit: MaterialKit): Object3D {
  const line = new Line(pointsGeometry(g.points), kit.line());
  if (kit.look.ghost) line.computeLineDistances();
  return line;
}

export const buildPoints = (g: GeometryMap["points"], kit: MaterialKit): Object3D =>
  new Points(pointsGeometry(g.points), kit.points(POINT_SIZE));

/** A smooth open tube through the path (centripetal Catmull-Rom, no overshoot). */
export function tubeGeometry(
  path: readonly V3[],
  radius: number,
  segments = tubeSegments(path.length),
): BufferGeometry {
  if (path.length < 2) return new BufferGeometry();
  const curve = new CatmullRomCurve3(path.map(vec), false, "centripetal");
  return new TubeGeometry(curve, segments, positive(radius), TESSELLATION.tubeRadial, false);
}

export const buildTube = (g: GeometryMap["tube"], kit: MaterialKit): Object3D =>
  new Mesh(tubeGeometry(g.path, g.radius), kit.surface());

/** `r(t)` samples: a tube with one sample per segment when it has a radius, a line otherwise. */
export function buildParametric(g: GeometryMap["parametric"], kit: MaterialKit): Object3D {
  if (g.radius > 0)
    return new Mesh(tubeGeometry(g.points, g.radius, g.points.length), kit.surface());
  return buildLine({ points: g.points }, kit);
}
