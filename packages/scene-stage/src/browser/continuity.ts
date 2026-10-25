import type { MotionFrame, MotionValue } from "@aporia/scene-runtime/motion";
import type { CompiledStage } from "../types.js";
import { nodeParts } from "../part-refs.js";
import { mergeFrames, type StagePresentation } from "../playback.js";
export interface StageAppearance {
  readonly stage: CompiledStage;
  readonly frame: MotionFrame;
  readonly state?: string | undefined;
}
export function handoffFrame(
  prior: StageAppearance,
  next: CompiledStage,
  base: MotionFrame,
  presentation: StagePresentation,
): MotionFrame {
  const initial = presentation.states[prior.state ?? ""] ?? {};
  return mergeFrames(mergeFrames(base, initial), compatibleAppearance(prior, next, base));
}
/** Carry explicit identities only across compatible coordinate and object hierarchies. */
export function compatibleAppearance(
  before: StageAppearance,
  next: CompiledStage,
  baseline: MotionFrame,
): MotionFrame {
  if (JSON.stringify(before.stage.spec.viewBox) !== JSON.stringify(next.spec.viewBox)) return {};
  const old = signatures(before.stage),
    current = signatures(next);
  return Object.fromEntries(
    Object.entries(before.frame).flatMap(([id, props]) => {
      if (!old.has(id) || old.get(id) !== current.get(id)) return [];
      const rest = baseline[id];
      if (!rest) return [];
      const kept = Object.fromEntries(
        Object.entries(props).filter((entry) => compatibleProperty(rest, id, entry)),
      );
      return [[id, kept]];
    }),
  );
}
function signatures(stage: CompiledStage): Map<string, string> {
  const result = new Map<string, string>();
  for (const node of stage.order) {
    const parent = node.parent ? result.get(node.parent) : "root",
      signature = JSON.stringify([
        parent,
        node.parent,
        node.kind,
        node.coordinates,
        node.units,
        node.viewport,
      ]);
    result.set(node.id, signature);
    for (const part of nodeParts(node)) result.set(`${node.id}.${part}`, signature + part);
    if (node.kind === "space3d")
      spatialSignatures(node.scene?.["objects"], node.id, signature, result);
  }
  for (const view of stage.spec.viewports ?? [])
    result.set(`_camera.${view.id}`, JSON.stringify([view.mode, view.projection]));
  return result;
}
function spatialSignatures(
  raw: unknown,
  space: string,
  parent: string,
  out: Map<string, string>,
): void {
  if (!Array.isArray(raw)) return;
  for (const value of raw) {
    const object = value as Record<string, unknown>,
      id = String(object["id"]),
      signature = JSON.stringify([parent, id, object["shape"]]);
    out.set(`${space}.${id}`, signature);
    spatialSignatures(object["children"], space, signature, out);
  }
}

function compatibleProperty(
  rest: MotionFrame[string],
  id: string,
  [key, value]: [string, MotionValue],
): boolean {
  const other = rest[key];
  if (
    (key === "quaternion" && rest["rotation"] !== undefined) ||
    (key === "rotation" && rest["quaternion"] !== undefined)
  )
    return true;
  if (other === undefined && id.startsWith("_camera.") && ["quaternion", "distance"].includes(key))
    return true;
  return other !== undefined && typeof value === typeof other && sameTopology(value, other);
}
function sameTopology(a: MotionValue, b: MotionValue): boolean {
  return !Array.isArray(a) || (Array.isArray(b) && a.length === b.length);
}
