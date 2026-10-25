import type { MotionValue } from "./plan.js";
/** Log-space motion keeps zoom and distance positive, including anticipatory easings. */
export function positiveMix(a: MotionValue, b: MotionValue, t: number): number {
  if (
    typeof a !== "number" ||
    typeof b !== "number" ||
    !(a > 0 && b > 0 && Number.isFinite(a) && Number.isFinite(b)) ||
    !Number.isFinite(t)
  )
    throw new Error("positive interpolation requires positive scalar endpoints");
  if (t === 0) return a;
  if (t === 1) return b;
  const exponent = Math.log(a) * (1 - t) + Math.log(b) * t;
  return Math.exp(
    Math.max(Math.log(Number.MIN_VALUE), Math.min(Math.log(Number.MAX_VALUE), exponent)),
  );
}
export function motionBlend(mode: "value" | "quaternion" | "positive" = "value"): typeof mix {
  return mode === "quaternion" ? quaternionMix : mode === "positive" ? positiveMix : mix;
}

/** Unclamped interpolation, unlike the compatible public interpolate helper. */
export function mix(a: MotionValue, b: MotionValue, t: number): MotionValue {
  if (!Number.isFinite(t)) throw new Error("non-finite motion progress");
  if (typeof a === "number" && typeof b === "number") {
    const value = a * (1 - t) + b * t;
    if (!Number.isFinite(value))
      throw new Error("motion interpolation produced a non-finite value");
    return value;
  }
  if (typeof a === "object" && typeof b === "object" && a.length === b.length)
    return a.map((v, i) => mix(v, b[i] as MotionValue, t));
  if (typeof a === "string" && typeof b === "string") return colorMix(a, b, t);
  throw new Error("motion values must have matching topology");
}
function rgba(s: string): number[] | undefined {
  if (!/^#[\da-f]{6}([\da-f]{2})?$/i.test(s)) return undefined;
  return [1, 3, 5, 7].map((i) => parseInt(s.slice(i, i + 2) || "ff", 16));
}
function colorMix(a: string, b: string, t: number): string {
  if (t === 0) return a;
  if (t === 1) return b;
  const x = rgba(a),
    y = rgba(b);
  if (!x || !y) return t < 1 ? a : b;
  return (
    "#" +
    x
      .map((v, i) =>
        Math.round(Math.max(0, Math.min(255, v + ((y[i] ?? v) - v) * t)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function finiteValue(value: MotionValue, depth = 0): boolean {
  if (depth > 16) return false;
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" || value.every((v) => finiteValue(v, depth + 1));
}
/** Normalized shortest-arc rotation; antipodal quaternions describe the same pose. */
export function quaternionMix(a: MotionValue, b: MotionValue, t: number): number[] {
  const x = quaternion(a),
    original = quaternion(b);
  const dot = x.reduce((sum, v, i) => sum + v * (original[i] ?? 0), 0);
  const y = dot < 0 ? original.map((v) => -v) : original;
  const cosine = Math.min(1, Math.abs(dot));
  const angle = Math.acos(cosine),
    sine = Math.sin(angle);
  const p = sine < 1e-6 ? 1 - t : Math.sin((1 - t) * angle) / sine;
  const q = sine < 1e-6 ? t : Math.sin(t * angle) / sine;
  return quaternion(x.map((v, i) => p * v + q * (y[i] ?? 0)));
}
function quaternion(value: MotionValue): number[] {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((v) => typeof v === "number"))
    throw new Error("rotation needs four quaternion coordinates");
  const coords = value,
    length = Math.hypot(...coords);
  if (!Number.isFinite(length) || length < 1e-12) throw new Error("invalid quaternion");
  return coords.map((v) => v / length);
}
