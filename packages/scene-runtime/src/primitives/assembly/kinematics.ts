import { RenderError } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import {
  compose,
  IDENTITY,
  pointAlong,
  rotateAbout,
  scaleAbout,
  translate,
  type Matrix,
} from "./geometry.js";
import type { Assembly, Joint, JointKind } from "./model.js";

/** Limits applied when a joint sets none: slides run along their whole track, scales stay legible. */
const DEFAULT_LIMITS: Readonly<Record<JointKind, readonly [number, number]>> = {
  rotate: [-360, 360],
  slide: [0, 1],
  scale: [0.2, 3],
};

/** O(expr) A number, boolean or expression over params as a number; RenderError when it cannot be evaluated. */
export function valueOf(value: unknown, ctx: RenderCtx, what: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value !== "string" || value.trim() === "")
    throw new RenderError(`${what} must be a number or an expression`);
  try {
    const n = ctx.evalExpr(value.trim());
    if (!Number.isFinite(n)) throw new RenderError(`${what} "${value}" is not a finite number`);
    return n;
  } catch (error) {
    throw error instanceof RenderError
      ? error
      : new RenderError(`${what} "${value}" cannot be evaluated`);
  }
}

/** O(expr) Whether an optional condition holds; an absent condition never does. */
export const holds = (value: unknown, ctx: RenderCtx, what: string): boolean =>
  value !== undefined && valueOf(value, ctx, what) !== 0;

export interface JointPose {
  /** Box-unit transform from the rest pose to the current pose, parents included. */
  readonly matrix: Matrix;
  /** The joint's value after its limits. */
  readonly value: number;
}

export type Pose = ReadonlyMap<string, JointPose>;

function local(joint: Joint, value: number): Matrix {
  if (joint.kind === "rotate") return rotateAbout(joint.pivot, value);
  if (joint.kind === "scale") return scaleAbout(joint.pivot, value);
  const start = joint.path[0] ?? { x: 0, y: 0 };
  const { p } = pointAlong(joint.path, value);
  return translate(p.x - start.x, p.y - start.y);
}

const clamp = (joint: Joint, n: number): number => {
  const [lo, hi] = DEFAULT_LIMITS[joint.kind];
  const min = joint.min ?? lo;
  const max = joint.max ?? hi;
  return Math.min(Math.max(n, Math.min(min, max)), Math.max(min, max));
};

/**
 * O(J * depth) Every joint's clamped value and world transform; a child joint is expressed in its
 * parent's frame, so it follows the parent (kinematic chain). RenderError on a parent cycle.
 */
export function solvePose(assembly: Assembly, ctx: RenderCtx): Pose {
  return poseFrom(assembly, (joint) =>
    clamp(joint, valueOf(joint.value, ctx, `joint ${joint.id} value`)),
  );
}

/** O(1) The value that leaves a joint where it was drawn: no turn, no travel, no growth. */
export const neutralOf = (joint: Joint): number => (joint.kind === "scale" ? 1 : 0);

/** O(1) The values a joint sweeps when it sets its own limits (both ends and the middle); none when it sets none. */
export const sweepOf = (joint: Joint): number[] =>
  joint.min === undefined || joint.max === undefined
    ? []
    : [joint.min, (joint.min + joint.max) / 2, joint.max];

/** O(J * depth) Every joint's world transform for values picked per joint. RenderError on a parent cycle. */
export function poseFrom(assembly: Assembly, pick: (joint: Joint) => number): Pose {
  const byId = new Map(assembly.joints.map((j) => [j.id, j] as const));
  const done = new Map<string, JointPose>();
  const visit = (joint: Joint, path: ReadonlySet<string>): JointPose => {
    const known = done.get(joint.id);
    if (known) return known;
    if (path.has(joint.id)) throw new RenderError(`joint ${joint.id} is its own ancestor`);
    const parentJoint = joint.parent === undefined ? undefined : byId.get(joint.parent);
    const parent = parentJoint ? visit(parentJoint, new Set([...path, joint.id])).matrix : IDENTITY;
    const value = pick(joint);
    const pose = { matrix: compose(parent, local(joint, value)), value };
    done.set(joint.id, pose);
    return pose;
  };
  for (const joint of assembly.joints) visit(joint, new Set());
  return done;
}

/** O(1) The box-unit transform of a piece riding on `joint` (identity when it rides on none). */
export const matrixOf = (pose: Pose, joint: string | undefined): Matrix =>
  joint === undefined ? IDENTITY : (pose.get(joint)?.matrix ?? IDENTITY);
