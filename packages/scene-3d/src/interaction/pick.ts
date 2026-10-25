import { Raycaster, Vector2, type Camera, type Object3D } from "three";

/** The nearest pickable spec object that owns a three.js node (meshes of a group child report the child). */
export function idOf(object: Object3D | null): string | undefined {
  for (let node = object; node; node = node.parent) {
    const id: unknown = node.userData["space3dId"];
    if (typeof id === "string") return node.userData["space3dPick"] === true ? id : undefined;
  }
  return undefined;
}

/** O(depth) True when the object and all its ancestors are visible. */
export const isShown = (object: Object3D): boolean => {
  for (let node: Object3D | null = object; node; node = node.parent)
    if (!node.visible) return false;
  return true;
};

/** Pointer position → normalised device coordinates for a canvas rect. */
export function toNdc(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): Vector2 {
  return new Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
}

/** O(meshes) First visible pickable object under a point (lines and points get a small tolerance). */
export function pickAt(ndc: Vector2, camera: Camera, root: Object3D): string | undefined {
  const raycaster = new Raycaster();
  raycaster.params.Line = { threshold: 0.06 };
  raycaster.params.Points = { threshold: 0.08 };
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(root, true).filter((hit) => isShown(hit.object));
  return hits.map((hit) => idOf(hit.object)).find((id) => id !== undefined);
}
