import type { MotionFrame } from "@aporia/scene-runtime/motion";
type Vector3 = readonly [number, number, number];
import { alignedOrientation } from "./orientation.js";
/** Fill an implicit look-at endpoint only when an explicit orientation needs a returning track. */
export function orientationEndpoints(
  start: MotionFrame,
  end: MotionFrame,
): { current: MotionFrame; final: MotionFrame } {
  const current = { ...start },
    final = { ...end };
  for (const id of new Set([...Object.keys(start), ...Object.keys(end)])) {
    if (!id.startsWith("_camera.")) continue;
    const before = current[id] ?? {},
      after = final[id] ?? {};
    if (before["quaternion"] === undefined && after["quaternion"] === undefined) continue;
    current[id] = cameraOrientation(before);
    final[id] = cameraOrientation(after);
  }
  return { current: alignedOrientation(current, final), final };
}
function cameraOrientation(pose: MotionFrame[string]): MotionFrame[string] {
  if (pose["quaternion"] !== undefined) return pose;
  const p = vector(pose["position"]),
    target = vector(pose["target"]);
  let z = normalize(p.map((v, i) => v - (target[i] ?? 0)));
  if (Math.hypot(z[0], z[2]) < 1e-12) z = normalize([z[0], z[1], z[2] + 0.0001]);
  const x = normalize([z[2], 0, -z[0]]),
    y = cross(z, x);
  return { ...pose, quaternion: fromBasis(x, y, z) };
}
function vector(value: unknown): [number, number, number] {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !value.every((v) => typeof v === "number" && Number.isFinite(v))
  )
    throw new Error("camera orientation transitions require known position and target");
  return value as [number, number, number];
}
function normalize(raw: readonly number[]): [number, number, number] {
  const length = Math.hypot(...raw);
  if (length < 1e-12) throw new Error("camera position must differ from target");
  return [(raw[0] ?? 0) / length, (raw[1] ?? 0) / length, (raw[2] ?? 0) / length];
}
function cross(a: Vector3, b: Vector3): [number, number, number] {
  const [x, y, z] = a,
    [u, v, w] = b;
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}
function fromBasis(x: Vector3, y: Vector3, z: Vector3): number[] {
  const [a, d, g] = x,
    [b, e, h] = y,
    [c, f, i] = z,
    trace = a + e + i;
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    return [(h - f) / s, (c - g) / s, (d - b) / s, s / 4];
  }
  if (a > e && a > i) {
    const s = 2 * Math.sqrt(1 + a - e - i);
    return [s / 4, (b + d) / s, (c + g) / s, (h - f) / s];
  }
  if (e > i) {
    const s = 2 * Math.sqrt(1 + e - a - i);
    return [(b + d) / s, s / 4, (f + h) / s, (c - g) / s];
  }
  const s = 2 * Math.sqrt(1 + i - a - e);
  return [(c + g) / s, (f + h) / s, s / 4, (d - b) / s];
}
