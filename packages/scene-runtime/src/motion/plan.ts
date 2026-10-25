/** Serializable animation plans. They describe visual changes, never teaching progress. */
export type MotionValue = number | string | readonly MotionValue[];
export type MotionFrame = Readonly<Record<string, Readonly<Record<string, MotionValue>>>>;
export type Easing =
  | "linear"
  | "smooth"
  | "easeIn"
  | "easeOut"
  | "easeInOut"
  | "anticipate"
  | "overshoot"
  | "thereAndBack"
  | "step";
export interface Tween {
  readonly kind: "tween";
  readonly target: string;
  readonly property: string;
  readonly from?: MotionValue;
  readonly to: MotionValue;
  readonly duration: number;
  readonly easing?: Easing;
  readonly interpolation?: "value" | "quaternion" | "positive";
}
export interface Pause {
  readonly kind: "pause";
  readonly duration: number;
}
export interface Marker {
  readonly kind: "marker";
  readonly name: string;
}
export interface Composition {
  readonly kind: "sequence" | "parallel" | "stagger";
  readonly clips: readonly MotionPlan[];
  /** Start-to-start delay in milliseconds, only for stagger. */
  readonly delay?: number;
}
export type MotionPlan = Tween | Pause | Marker | Composition;
export interface Track extends Tween {
  readonly start: number;
  readonly end: number;
}
export interface Lane {
  readonly target: string;
  readonly property: string;
  readonly tracks: readonly Track[];
}
export interface CompiledMotion {
  readonly duration: number;
  readonly baseline: MotionFrame;
  readonly lanes: readonly Lane[];
  readonly markers: Readonly<Record<string, number>>;
}
export const MOTION_LIMITS = {
  clips: 1024,
  depth: 12,
  duration: 60_000,
  valueItems: 512_000,
  targets: 4096,
  properties: 64,
  identityLength: 200,
  valueBytes: 4 * 1024 * 1024,
} as const;
