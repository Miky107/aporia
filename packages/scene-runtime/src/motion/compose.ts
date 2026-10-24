import type { Motion, Timeline } from "./index.js";
import { compileMotion } from "./compile.js";
import { sampleMotion } from "./sample.js";
import { motionCursor } from "./cursor.js";
import type { MotionFrame, MotionPlan, CompiledMotion } from "./plan.js";

export interface ComposedTimeline extends Timeline {
  readonly duration: number;
  readonly markers: Readonly<Record<string, number>>;
  sample(time: number): MotionFrame;
  pause(): void;
  resume(): void;
  reverse(): void;
  finish(): void;
}
export interface ComposeOptions {
  readonly baseline?: MotionFrame;
  readonly apply: (frame: MotionFrame) => void;
}
export function composeMotion(
  owner: Motion,
  plan: MotionPlan,
  options: ComposeOptions,
): ComposedTimeline {
  const compiled: CompiledMotion = compileMotion(plan, options.baseline);
  const cursor = motionCursor(compiled);
  const timeline = owner.timeline({
    duration: compiled.duration,
    easing: "linear",
    apply: (p) => {
      options.apply(cursor.sample(p * compiled.duration));
    },
  });
  return Object.assign(timeline, {
    duration: compiled.duration,
    markers: compiled.markers,
    sample: (ms: number) => sampleMotion(compiled, ms),
    reverse: () => {
      timeline.play({ to: 0 });
    },
    finish: () => {
      timeline.seek(1);
    },
  });
}
