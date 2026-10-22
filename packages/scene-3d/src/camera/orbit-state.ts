import type { V3 } from "../expr/evaluate.js";

/** Spherical camera around a target: `theta` turns about +Y, `phi` is measured from +Y. */
export interface OrbitState {
  readonly target: V3;
  readonly radius: number;
  readonly theta: number;
  readonly phi: number;
  /** Zoom bounds, fixed from the initial view. */
  readonly minRadius: number;
  readonly maxRadius: number;
}

const PHI_MARGIN = 0.05;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** O(1) State that puts the camera at `position` looking at `target`. */
export function orbitFrom(position: V3, target: V3): OrbitState {
  const [dx, dy, dz] = [position[0] - target[0], position[1] - target[1], position[2] - target[2]];
  const radius = Math.max(1e-3, Math.hypot(dx, dy, dz));
  return {
    target,
    radius,
    theta: Math.atan2(dx, dz),
    phi: clamp(Math.acos(clamp(dy / radius, -1, 1)), PHI_MARGIN, Math.PI - PHI_MARGIN),
    minRadius: radius * 0.2,
    maxRadius: radius * 6,
  };
}

/** O(1) Camera position for a state. */
export function orbitPosition(s: OrbitState): V3 {
  const ring = s.radius * Math.sin(s.phi);
  return [
    s.target[0] + ring * Math.sin(s.theta),
    s.target[1] + s.radius * Math.cos(s.phi),
    s.target[2] + ring * Math.cos(s.theta),
  ];
}

/** O(1) Turns the camera; the pole is never crossed. */
export const rotateOrbit = (s: OrbitState, dTheta: number, dPhi: number): OrbitState => ({
  ...s,
  theta: s.theta + dTheta,
  phi: clamp(s.phi + dPhi, PHI_MARGIN, Math.PI - PHI_MARGIN),
});

/** O(1) `factor` < 1 moves closer. */
export const zoomOrbit = (s: OrbitState, factor: number): OrbitState => ({
  ...s,
  radius: clamp(s.radius * factor, s.minRadius, s.maxRadius),
});

/** Fallback view: three-quarter, slightly above, far enough to see a sphere of `radius` with this field of view. */
export function fitView(
  center: V3,
  radius: number,
  fovDeg: number,
  aspect = 1,
): { position: V3; target: V3 } {
  const vertical = (fovDeg * Math.PI) / 360;
  const horizontal = Math.atan(Math.tan(vertical) * Math.max(aspect, 0.01));
  const distance = (Math.max(radius, 0.5) / Math.sin(Math.min(vertical, horizontal))) * 1.15;
  const dir: V3 = [0.62, 0.48, 0.62];
  const norm = Math.hypot(...dir);
  return {
    target: center,
    position: [
      center[0] + (dir[0] / norm) * distance,
      center[1] + (dir[1] / norm) * distance,
      center[2] + (dir[2] / norm) * distance,
    ],
  };
}
