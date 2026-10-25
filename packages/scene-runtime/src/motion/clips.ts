import type { Composition, Easing, Marker, MotionPlan, MotionValue, Pause, Tween } from "./plan.js";

export const sequence = (...clips: readonly MotionPlan[]): Composition => ({
  kind: "sequence",
  clips,
});
export const parallel = (...clips: readonly MotionPlan[]): Composition => ({
  kind: "parallel",
  clips,
});
export const stagger = (delay: number, ...clips: readonly MotionPlan[]): Composition => ({
  kind: "stagger",
  delay,
  clips,
});
export const wait = (duration: number): Pause => ({ kind: "pause", duration });
export const marker = (name: string): Marker => ({ kind: "marker", name });
export const tween = (options: Omit<Tween, "kind">): Tween => ({ kind: "tween", ...options });
export function keyframes(options: {
  target: string;
  property: string;
  values: readonly MotionValue[];
  duration: number;
  easing?: Easing;
  interpolation?: Tween["interpolation"];
}): Composition {
  if (options.values.length < 2) throw new Error("keyframes need at least two values");
  const duration = options.duration / (options.values.length - 1);
  return sequence(
    ...options.values.slice(1).map((to, i) =>
      tween({
        target: options.target,
        property: options.property,
        from: options.values[i] as MotionValue,
        to,
        duration,
        ...(options.easing === undefined ? {} : { easing: options.easing }),
        ...(options.interpolation === undefined ? {} : { interpolation: options.interpolation }),
      }),
    ),
  );
}
