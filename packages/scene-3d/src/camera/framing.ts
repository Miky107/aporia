import { Box3, Sphere, Vector3, InstancedMesh, type Object3D } from "three";
import type { V3 } from "../expr/evaluate.js";
import { orbitPosition, type OrbitState } from "./orbit-state.js";

export interface CameraPose {
  readonly position: V3;
  readonly target: V3;
}
export interface CameraCue {
  readonly objects?: readonly string[] | undefined;
  readonly position?: readonly number[] | undefined;
  readonly target?: readonly number[] | undefined;
  readonly padding?: number | undefined;
  readonly duration?: number | undefined;
}

/** Visible geometry in world space, including transformed children. */
export function worldBounds(roots: readonly Object3D[]): Box3 {
  const box = new Box3();
  for (const root of visibleRoots(roots)) {
    root.updateWorldMatrix(true, true);
    root.traverseVisible((object) => {
      if (object instanceof InstancedMesh) {
        object.computeBoundingBox();
        if (object.boundingBox)
          box.union(object.boundingBox.clone().applyMatrix4(object.matrixWorld));
        return;
      }
      const geometry = (
        object as Object3D & { geometry?: { boundingBox: Box3 | null; computeBoundingBox(): void } }
      ).geometry;
      if (!geometry) return;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox)
        box.union(geometry.boundingBox.clone().applyMatrix4(object.matrixWorld));
    });
  }
  return box;
}

/** Removes repeated/nested roots so each visible subtree is traversed once. O(roots × depth). */
function visibleRoots(roots: readonly Object3D[]): Object3D[] {
  const unique = new Set(roots);
  return [...unique].filter((root) => {
    if (!root.visible) return false;
    for (let parent = root.parent; parent; parent = parent.parent) {
      if (!parent.visible || unique.has(parent)) return false;
    }
    return true;
  });
}

/** Fits a bounding sphere at the current viewing angle, respecting the narrower field of view. */
export function frameBounds(
  bounds: Box3,
  orbit: OrbitState,
  options: { fov: number; aspect: number; padding?: number | undefined },
): CameraPose | undefined {
  const { fov, aspect, padding = 1.2 } = options;
  if (bounds.isEmpty()) return undefined;
  const sphere = bounds.getBoundingSphere(new Sphere());
  const half = Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1, Math.max(0.01, aspect)));
  const distance = (Math.max(1e-5, sphere.radius) * padding) / Math.sin(half);
  const direction = new Vector3(...orbitPosition(orbit))
    .sub(new Vector3(...orbit.target))
    .normalize();
  const position = sphere.center.clone().addScaledVector(direction, distance);
  return {
    position: position.toArray() as unknown as V3,
    target: sphere.center.toArray() as unknown as V3,
  };
}
