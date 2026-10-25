import { normalizeQuaternion } from "@aporia/core/quaternion";
import type { StageTheme } from "../types.js";
import { roleInk } from "../render/ink.js";
import { validateSpatialPose } from "./pose-contract.js";
import { visualAlpha } from "../render/alpha.js";
import { Matrix4, Quaternion, Vector3, Euler } from "three";
import type { SceneGraph, Entry } from "@aporia/scene-3d/kernel";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
/** Visual tracks touch transforms/materials, never rebuild geometry for an opacity change. */
export function applySpatialPose(
  graph: SceneGraph,
  space: string,
  frame: MotionFrame,
  theme?: StageTheme,
): boolean {
  let changed = false;
  const roles = new Map<object, string>();
  const inherited = new Map<object, number>();
  for (const entry of graph.entries) {
    const given = frame[`${space}.${entry.node.id}`],
      prior = cache.get(entry),
      parent = inherited.get(entry.wrapper.parent ?? graph.root) ?? 1,
      pose = given ?? {},
      role = inheritedRole(entry, pose, roles),
      color = role && theme ? roleInk(role, theme) : undefined;
    roles.set(entry.wrapper, role);
    const alpha = parent * visualAlpha({ visible: Number(entry.node.look.visible), ...pose });
    inherited.set(entry.wrapper, alpha * entry.node.look.opacity);
    const current = { node: entry.node, pose: given, alpha, color, kit: entry.kit };
    if (samePose(prior, current)) continue;
    validateSpatialPose(pose);
    cache.set(entry, current);
    changed = entry.kit.setColor(color) || changed;
    applyEntry(entry, pose, alpha);
  }
  resolvePaintOpacity(graph);
  graph.root.updateMatrixWorld(false);
  return changed;
}
interface CachedPose {
  node: Entry["node"];
  pose: MotionFrame[string] | undefined;
  alpha: number;
  color: string | undefined;
  kit: Entry["kit"];
}
const cache = new WeakMap<Entry, CachedPose>();
function samePose(prior: CachedPose | undefined, next: CachedPose): boolean {
  return (
    prior?.node === next.node &&
    prior.pose === next.pose &&
    prior.alpha === next.alpha &&
    prior.color === next.color &&
    prior.kit === next.kit
  );
}
function applyEntry(entry: Entry, pose: MotionFrame[string], alpha: number): void {
  const p = entry.node.transform.position,
    r = entry.node.transform.rotation,
    s = entry.node.transform.scale;
  const position = new Vector3(...((pose["position"] ?? p) as [number, number, number]));
  const scale = new Vector3(...((pose["scale"] ?? s) as [number, number, number]));
  const quaternion = Array.isArray(pose["quaternion"])
    ? new Quaternion(...normalizeQuaternion(pose["quaternion"] as number[]))
    : new Quaternion().setFromEuler(
        new Euler(...((pose["rotation"] ?? r) as [number, number, number])),
      );
  entry.wrapper.matrix
    .makeTranslation(...entry.node.transform.pivot)
    .multiply(new Matrix4().compose(new Vector3(), quaternion, scale))
    .multiply(
      new Matrix4().makeTranslation(
        position.x - entry.node.transform.pivot[0],
        position.y - entry.node.transform.pivot[1],
        position.z - entry.node.transform.pivot[2],
      ),
    );
  entry.wrapper.matrixWorldNeedsUpdate = true;
  entry.wrapper.visible = alpha > 0 && entry.node.look.opacity > 0;
  entry.kit.setOpacityFactor(alpha);
  entry.content.visible = entry.kit.opacity > 0;
}

export function spatialOpacity(entry: Entry): number {
  return paintOpacity.get(entry) ?? entry.kit.opacity;
}

function inheritedRole(
  entry: Entry,
  pose: MotionFrame[string],
  roles: Map<object, string>,
): string {
  return String(pose["role"] || roles.get(entry.wrapper.parent ?? entry.wrapper) || "");
}

const paintOpacity = new WeakMap<Entry, number>();
/** Group annotations follow visible descendant paint, without multiplying inherited color alpha twice. */
function resolvePaintOpacity(graph: SceneGraph): void {
  const subtrees = new Map<object, number>();
  for (let i = graph.entries.length - 1; i >= 0; i -= 1) {
    const entry = graph.entries[i];
    if (!entry) continue;
    const alpha = entry.wrapper.visible
      ? Math.max(entry.kit.opacity, subtrees.get(entry.wrapper) ?? 0)
      : 0;
    paintOpacity.set(entry, alpha);
    const parent = entry.wrapper.parent ?? graph.root;
    subtrees.set(parent, Math.max(subtrees.get(parent) ?? 0, alpha));
  }
}
