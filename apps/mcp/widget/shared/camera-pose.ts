import { normalizeQuaternion } from "@aporia/core/quaternion";
import type { CameraPose } from "../../src/shared/types.js";
/** Preserve full native camera orientation across host/program messages and reopening. */
export function readCameraPose(value: unknown): CameraPose | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  const data = value as Record<string, unknown>,
    position = data["position"],
    target = data["target"],
    quaternion = data["quaternion"],
    distance = data["distance"];
  if (!vector(position, 3) || !vector(target, 3) || !validOptional(quaternion, distance)) return;
  if (Math.hypot(...position.map((v, i) => v - (target[i] ?? 0))) < 1e-9) return;
  return {
    position: position as [number, number, number],
    target: target as [number, number, number],
    ...(quaternion === undefined
      ? {}
      : { quaternion: normalizeQuaternion(quaternion as number[]) }),
    ...(distance === undefined ? {} : { distance: distance as number }),
  };
}
function vector(value: unknown, length: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}
function validOptional(quaternion: unknown, distance: unknown): boolean {
  const rotation =
    quaternion === undefined || (vector(quaternion, 4) && quaternion.some((v) => v !== 0));
  const radius =
    distance === undefined ||
    (typeof distance === "number" && Number.isFinite(distance) && distance > 0);
  return rotation && radius;
}
