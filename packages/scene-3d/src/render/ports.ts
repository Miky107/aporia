import type { Camera, Object3D, Vector2 } from "three";

/** What the mount needs from a renderer: its size, one draw and its release. `webgl.ts` implements it for real. */
export interface RenderPort {
  setSize(width: number, height: number): void;
  draw(scene: Object3D, camera: Camera): void;
  dispose(): void;
}

/** Id of the pickable object under a normalised device coordinate, or undefined. */
export interface PickPort {
  pick(ndc: Vector2, camera: Camera, root: Object3D): string | undefined;
}
