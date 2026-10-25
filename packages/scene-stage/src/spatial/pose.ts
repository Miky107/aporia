import { Matrix4, Quaternion, Vector3, Euler } from "three";
import type { SceneGraph, Entry } from "@aporia/scene-3d/kernel";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
/** Visual tracks touch transforms/materials, never rebuild geometry for an opacity change. */
export function applySpatialPose(graph: SceneGraph, space: string, frame: MotionFrame): void {
  for (const entry of graph.entries) {
    const given = frame[`${space}.${entry.node.id}`],
      prior = cache.get(entry);
    if (prior?.node === entry.node && prior.pose === given) continue;
    cache.set(entry, { node: entry.node, pose: given });
    const pose = given ?? {};
    applyEntry(entry, pose);
  }
  graph.root.updateMatrixWorld(false);
}
const cache = new WeakMap<Entry, { node: Entry["node"]; pose: MotionFrame[string] | undefined }>();
function applyEntry(entry: Entry, pose: MotionFrame[string]): void {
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
  entry.wrapper.visible =
    Number(pose["visible"] ?? Number(entry.node.look.visible)) > 0 &&
    Number(pose["opacity"] ?? 1) > 0 &&
    entry.node.look.opacity > 0;
  entry.kit.setOpacityFactor(Number(pose["opacity"] ?? 1));
}
