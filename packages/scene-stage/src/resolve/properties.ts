import type { CompiledStage, StageContext } from "../types.js";
import type { StageNode } from "../schema.js";
import type { MotionValue } from "@aporia/scene-runtime/motion";
import { numberOf } from "../geometry/generate.js";

export const NUMERIC_PROPERTIES = [
  "x",
  "y",
  "z",
  "scaleX",
  "scaleY",
  "scaleZ",
  "rotate",
  "opacity",
  "visible",
  "width",
  "height",
  "radius",
  "strokeWidth",
  "draw",
  "fillProgress",
  "fontSize",
  "growth",
  "emphasis",
  "trimStart",
  "trimEnd",
] as const;
export type NodePose = Readonly<Record<string, MotionValue>>;
interface Cached {
  key: string;
  base: NodePose;
  pose: NodePose | undefined;
  result: NodePose;
}
const caches = new WeakMap<CompiledStage, Map<string, Cached>>();
export function properties(
  stage: CompiledStage,
  node: StageNode,
  context: StageContext,
  paramKey = JSON.stringify(context.params),
): NodePose {
  let cache = caches.get(stage);
  if (!cache) {
    cache = new Map();
    caches.set(stage, cache);
  }
  const key = `${paramKey}:${context.locale}:${String(context.width)}:${String(context.height)}`;
  const old = cache.get(node.id),
    base = old?.key === key ? old.base : baseProperties(stage, node, context);
  const pose = context.pose?.[node.id];
  validatePose(pose);
  if (old?.base === base && old.pose === pose) return old.result;
  const result = pose ? { ...base, ...pose } : base;
  cache.set(node.id, { key, base, pose, result });
  return result;
}
export function validatePose(pose: NodePose | undefined): void {
  if (!pose) return;
  if (pose["rotation"] !== undefined && pose["quaternion"] !== undefined)
    throw new Error("use one orientation representation per object and choreography");
  for (const [key, value] of Object.entries(pose)) {
    validateStructured(key, value);
    if (
      (NUMERIC_PROPERTIES as readonly string[]).includes(key) &&
      (typeof value !== "number" || !Number.isFinite(value))
    )
      throw new Error(`stage visual property must be finite: ${key}`);
    if (
      ![
        ...NUMERIC_PROPERTIES,
        "value",
        "points",
        "paths",
        "affine",
        "text",
        "role",
        "position",
        "target",
        "quaternion",
        "distance",
        "rotation",
        "scale",
      ].includes(key)
    )
      throw new Error(`unknown stage visual property: ${key}`);
  }
}
function baseProperties(stage: CompiledStage, node: StageNode, context: StageContext): NodePose {
  const locals = { viewportWidth: context.width, viewportHeight: context.height };
  const values: Record<string, MotionValue> = Object.fromEntries(
    NUMERIC_PROPERTIES.map((key) => [key, numberOf(stage, node[key], context.params, locals)]),
  );
  values["role"] = node.role;
  values["value"] = Array.isArray(node.value)
    ? node.value.map((v) => numberOf(stage, v, context.params))
    : numberOf(stage, node.value, context.params);
  if (node.affine) values["affine"] = node.affine.map((v) => numberOf(stage, v, context.params));
  if (node.text !== undefined)
    values["text"] = node.text.replace(/\{([A-Za-z][\w]*)\}/g, (match: string, key: string) => {
      const value = context.params[key];
      return value === undefined
        ? match
        : new Intl.NumberFormat(context.locale, { maximumFractionDigits: 4 }).format(value);
    });
  if (node.points)
    values["points"] = node.points.map((p) => p.map((v) => numberOf(stage, v, context.params)));
  return values;
}

function validateStructured(key: string, value: MotionValue): void {
  const lengths: Readonly<Record<string, number>> = {
    position: 3,
    target: 3,
    rotation: 3,
    scale: 3,
    quaternion: 4,
    affine: 6,
  };
  const length = lengths[key];
  if (length && !finiteVector(value, length)) throw new Error(`invalid stage vector: ${key}`);
  validateQuaternion(key, value);
  if (key === "distance" && !(typeof value === "number" && Number.isFinite(value) && value > 0))
    throw new Error("camera distance must be positive");
  if (["paths", "points", "value"].includes(key) && !finiteTree(value))
    throw new Error(`non-finite stage values: ${key}`);
}
function finiteTree(value: MotionValue): boolean {
  return typeof value === "number"
    ? Number.isFinite(value)
    : Array.isArray(value)
      ? value.every(finiteTree)
      : false;
}

function finiteVector(value: MotionValue, length: number): boolean {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every((v) => typeof v === "number" && Number.isFinite(v))
  );
}

function validateQuaternion(key: string, value: MotionValue): void {
  if (key === "quaternion" && Array.isArray(value) && Math.hypot(...(value as number[])) < 1e-9)
    throw new Error("zero quaternion");
}
