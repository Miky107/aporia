import { Euler, Matrix4 } from "three";
import type { ResolvedTransform } from "./types.js";

/** O(1) Local matrix of a node: turn and scale about the pivot, then sit at the position. */
export function localMatrix(t: ResolvedTransform): Matrix4 {
  const toPivot = new Matrix4().makeTranslation(t.pivot[0], t.pivot[1], t.pivot[2]);
  const turn = new Matrix4().makeRotationFromEuler(
    new Euler(t.rotation[0], t.rotation[1], t.rotation[2]),
  );
  const scale = new Matrix4().makeScale(t.scale[0], t.scale[1], t.scale[2]);
  const offset = new Matrix4().makeTranslation(
    t.position[0] - t.pivot[0],
    t.position[1] - t.pivot[1],
    t.position[2] - t.pivot[2],
  );
  return toPivot.multiply(turn).multiply(scale).multiply(offset);
}
