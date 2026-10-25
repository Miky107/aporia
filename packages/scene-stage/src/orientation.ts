import type { MotionFrame, MotionValue } from "@aporia/scene-runtime/motion";
/** Rotation and quaternion are alternative descriptions of one orientation. */
export function orientationOverrides(
  base: MotionFrame[string] = {},
  next: MotionFrame[string],
): MotionFrame[string] {
  const { rotation, quaternion, ...rest } = base;
  return {
    ...rest,
    ...(!Object.hasOwn(next, "quaternion") && rotation !== undefined ? { rotation } : {}),
    ...(!Object.hasOwn(next, "rotation") && quaternion !== undefined ? { quaternion } : {}),
    ...next,
  };
}
/** Express the starting appearance in the destination's representation before compiling tracks. */
export function alignedOrientation(current: MotionFrame, final: MotionFrame): MotionFrame {
  const result = { ...current };
  for (const [id, props] of Object.entries(final)) {
    const source = current[id];
    if (!source) continue;
    if (props["quaternion"] !== undefined && source["rotation"] !== undefined)
      result[id] = orientationOverrides(source, { quaternion: quaternionOf(source["rotation"]) });
    else if (props["rotation"] !== undefined && source["quaternion"] !== undefined)
      result[id] = orientationOverrides(source, { rotation: rotationOf(source["quaternion"]) });
  }
  return result;
}
function vector(value: MotionValue | undefined, size: number): number[] {
  if (
    !Array.isArray(value) ||
    value.length !== size ||
    !value.every((v) => typeof v === "number" && Number.isFinite(v))
  )
    throw new Error("invalid stage orientation");
  return value as number[];
}
function quaternionOf(value: MotionValue | undefined): number[] {
  const [x = 0, y = 0, z = 0] = vector(value, 3).map((v) => v / 2),
    c1 = Math.cos(x),
    c2 = Math.cos(y),
    c3 = Math.cos(z),
    s1 = Math.sin(x),
    s2 = Math.sin(y),
    s3 = Math.sin(z);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}
function rotationOf(value: MotionValue | undefined): number[] {
  const raw = vector(value, 4),
    length = Math.hypot(...raw);
  if (length < 1e-9) throw new Error("zero quaternion");
  const [x = 0, y = 0, z = 0, w = 1] = raw.map((v) => v / length),
    m13 = 2 * (x * z + y * w),
    middle = Math.asin(Math.max(-1, Math.min(1, m13)));
  return Math.abs(m13) < 0.9999999
    ? [
        Math.atan2(2 * (x * w - y * z), 1 - 2 * (x * x + y * y)),
        middle,
        Math.atan2(2 * (z * w - x * y), 1 - 2 * (y * y + z * z)),
      ]
    : [Math.atan2(2 * (y * z + x * w), 1 - 2 * (x * x + z * z)), middle, 0];
}

export function assertOrientations(frame: MotionFrame): void {
  for (const [id, props] of Object.entries(frame))
    if (props["rotation"] !== undefined && props["quaternion"] !== undefined)
      throw new Error(`use one orientation representation per object and choreography: ${id}`);
}
