import { Matrix4, Quaternion, Vector3, type Camera } from "three";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
function aimed(position: readonly number[], target: readonly number[], up: Vector3): Quaternion {
  const matrix = new Matrix4().lookAt(
    new Vector3(...(position as [number, number, number])),
    new Vector3(...(target as [number, number, number])),
    up,
  );
  return new Quaternion().setFromRotationMatrix(matrix);
}
/** Keep the full displayed orientation, including roll, when an orbit gesture takes over. */
export function orbitOrientation(camera: Camera, target: readonly number[]): Quaternion {
  return aimed(camera.position.toArray(), target, camera.up).invert().multiply(camera.quaternion);
}
export function readerOrbitPose(
  position: readonly number[],
  target: readonly number[],
  offset?: Quaternion,
): MotionFrame[string] {
  return {
    position,
    target,
    ...(offset
      ? {
          quaternion: aimed(position, target, new Vector3(0, 1, 0))
            .multiply(offset)
            .toArray(),
        }
      : {}),
  };
}

export function orbitDrag(
  delta: readonly [number, number],
  offset?: Quaternion,
): readonly [number, number] {
  const vector = new Vector3(delta[0], -delta[1], 0);
  if (offset) vector.applyQuaternion(offset);
  return [vector.x, -vector.y];
}
