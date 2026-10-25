/** Normalize finite nonzero rotations without squaring large values or losing small ones. */
export function normalizeQuaternion(value: readonly number[]): [number, number, number, number] {
  if (value.length !== 4 || !value.every(Number.isFinite)) throw new Error("invalid quaternion");
  const scale = Math.max(...value.map(Math.abs));
  if (scale === 0) throw new Error("zero quaternion");
  const scaled = value.map((v) => v / scale),
    length = Math.hypot(...scaled);
  return scaled.map((v) => v / length) as [number, number, number, number];
}
