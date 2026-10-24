import type { Easing } from "./plan.js";

/** Time is bounded; overshooting values remain available to geometric properties. */
export function easingAt(name: Easing, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return EASINGS[name](u);
}
const smooth = (t: number): number => t * t * (3 - 2 * t);
const backIn = (t: number): number => t * t * (2.70158 * t - 1.70158);
const EASINGS: Readonly<Record<Easing, (t: number) => number>> = {
  linear: (t) => t,
  smooth,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeInOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  anticipate: backIn,
  overshoot: (t) => 1 - backIn(1 - t),
  thereAndBack: (t) => smooth(t < 0.5 ? 2 * t : 2 - 2 * t),
  step: (t) => (t < 1 ? 0 : 1),
};
