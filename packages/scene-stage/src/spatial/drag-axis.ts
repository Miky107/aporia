import type { Ray, Matrix4 } from "three";
import { Vector3, Vector2, type Camera, Raycaster } from "three";

/** Closest point on a transformed model axis. A nearly end-on axis has no stable drag. */
export function axisCoordinate(ray: Ray, origin: Vector3, axis: Vector3): number | undefined {
  const length = axis.length();
  if (length < 1e-10) return undefined;
  const direction = axis.clone().divideScalar(length),
    dot = ray.direction.dot(direction),
    denominator = 1 - dot * dot;
  if (denominator < 1e-5) return undefined;
  const delta = origin.clone().sub(ray.origin);
  return (dot * ray.direction.dot(delta) - direction.dot(delta)) / denominator / length;
}
export function pointerRay(
  event: { clientX: number; clientY: number },
  canvas: HTMLCanvasElement,
  camera: Camera,
  ndc?: { x: number; y: number },
): Ray {
  const box = canvas.getBoundingClientRect(),
    ray = new Raycaster();
  ray.setFromCamera(
    new Vector2(
      ndc?.x ?? (2 * (event.clientX - box.left)) / box.width - 1,
      ndc?.y ?? 1 - (2 * (event.clientY - box.top)) / box.height,
    ),
    camera,
  );
  return ray.ray;
}
export function modelAxis(matrix: Matrix4, axis: "x" | "y" | "z"): Vector3 {
  const i = { x: 0, y: 4, z: 8 }[axis],
    e = matrix.elements;
  return new Vector3(e[i], e[i + 1], e[i + 2]);
}
export function snapParameter(
  value: number,
  domain: { min: number; max: number; step: number },
): number {
  const snapped =
    domain.step > 0
      ? domain.min + Math.round((value - domain.min) / domain.step) * domain.step
      : value;
  return Math.max(domain.min, Math.min(domain.max, snapped));
}
