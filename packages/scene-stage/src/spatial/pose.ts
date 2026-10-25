import { validatePose } from "../resolve/properties.js";
import { visualAlpha } from "../render/alpha.js";
import { Matrix4, Quaternion, Vector3, Euler } from "three";
import type { SceneGraph, Entry } from "@aporia/scene-3d/kernel";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
/** Visual tracks touch transforms/materials, never rebuild geometry for an opacity change. */
export function applySpatialPose(graph: SceneGraph, space: string, frame: MotionFrame): void {
  const inherited = new Map<object, number>();
  for (const entry of graph.entries) {
    const given = frame[`${space}.${entry.node.id}`],
      prior = cache.get(entry),
      parent = inherited.get(entry.wrapper.parent ?? graph.root) ?? 1,
      pose = given ?? {},
      alpha = parent * visualAlpha({ visible: Number(entry.node.look.visible), ...pose });
    inherited.set(entry.wrapper, alpha * entry.node.look.opacity);
    if (prior?.node === entry.node && prior.pose === given && prior.alpha === alpha) continue;
    validatePose(given);
    cache.set(entry, { node: entry.node, pose: given, alpha });
    applyEntry(entry, pose, alpha);
  }
  graph.root.updateMatrixWorld(false);
}
const cache = new WeakMap<
  Entry,
  { node: Entry["node"]; pose: MotionFrame[string] | undefined; alpha: number }
>();
function applyEntry(entry: Entry, pose: MotionFrame[string], alpha: number): void {
  const p = entry.node.transform.position,
    r = entry.node.transform.rotation,
    s = entry.node.transform.scale;
  const position = new Vector3(...((pose["position"] ?? p) as [number, number, number]));
  const scale = new Vector3(...((pose["scale"] ?? s) as [number, number, number]));
  const quaternion = Array.isArray(pose["quaternion"])
    ? new Quaternion(...(pose["quaternion"] as [number, number, number, number])).normalize()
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
}

export function spatialOpacity(entry: Entry): number {
  return (cache.get(entry)?.alpha ?? 1) * entry.node.look.opacity;
}
