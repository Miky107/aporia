import { normalizeQuaternion } from "@aporia/core/quaternion";
import { validatePose } from "./resolve/properties.js";
import { orientationOverrides, assertOrientations } from "./orientation.js";
import { orientationEndpoints } from "./camera-orientation.js";
import {
  compileMotion,
  sampleMotion,
  createMotion,
  immutable,
  parallel,
  tween,
  type MotionClock,
  type MotionFrame,
  type MotionPlan,
  type MotionValue,
  type ComposedTimeline,
} from "@aporia/scene-runtime/motion";

export interface StagePresentation {
  readonly initial: string;
  readonly states: Readonly<Record<string, MotionFrame>>;
  readonly transitions?: readonly { from: string; to: string; clips: MotionPlan }[];
}
export function mergeFrames(base: MotionFrame, overrides: MotionFrame): MotionFrame {
  const result = { ...base };
  for (const [id, props] of Object.entries(overrides))
    result[id] = orientationOverrides(base[id], props);
  return immutable(result);
}
/** Presentation has no reader controls and never emits learning or interaction evidence. */
export class StagePlayer {
  private readonly owner;
  private timeline: ComposedTimeline | undefined;
  private state: string;
  private current: MotionFrame = {};
  private disposed = false;
  private muted = new Map<string, MotionFrame[string]>();
  constructor(
    private readonly presentation: StagePresentation,
    clock: MotionClock,
    private readonly options: {
      base: () => MotionFrame;
      apply: (pose: MotionFrame) => void;
      check?: (pose: MotionFrame) => void;
      reducedMotion?: boolean;
    },
  ) {
    this.presentation = immutable(structuredClone(presentation));
    this.owner = createMotion(clock, options.reducedMotion);
    this.state = presentation.initial;
    this.go(this.state, false);
  }
  snapshot(): MotionFrame {
    return this.current;
  }
  stateId(): string {
    return this.state;
  }
  go(id: string, animate = false): void {
    this.prepare(id, animate)();
  }
  /** Validate a complete transition without changing the displayed appearance or allocating a clock. */
  prepare(id: string, animate = false): () => void {
    if (this.disposed) return () => {};
    const state = Object.hasOwn(this.presentation.states, id)
      ? this.presentation.states[id]
      : undefined;
    if (!state) throw new Error(`unknown stage presentation: ${id}`);
    Object.values(state).forEach(validatePose);
    if (!animate) {
      assertOrientations(state);
      this.options.check?.(state);
      return () => {
        if (!this.disposed) this.cut(id, state);
      };
    }
    const prior = this.state,
      appearance = this.current,
      base = this.options.base(),
      signature = JSON.stringify(base);
    const prepared = this.plan(id, state, base);
    return () => {
      if (this.disposed) return;
      const fresh = this.options.base();
      const changed =
        this.current !== appearance || this.state !== prior || JSON.stringify(fresh) !== signature;
      this.play(id, state, changed ? this.plan(id, state, fresh) : prepared);
    };
  }
  /** Prepare a paused handoff without changing the destination until every view is ready. */
  prepareFrom(frame: MotionFrame, from: string | undefined, id: string): () => void {
    const state = this.presentation.states[id];
    if (!state) throw new Error(`unknown stage presentation: ${id}`);
    const planned = this.plan(id, state, this.options.base(), { frame, from });
    return () => {
      if (this.disposed) return;
      this.pause();
      this.play(id, state, planned);
    };
  }
  private plan(
    id: string,
    state: MotionFrame,
    base: MotionFrame,
    origin = {
      frame: this.current,
      from: this.state as string | undefined,
    },
  ) {
    const prior = origin.from;
    const { current, final } = orientationEndpoints(
      mergeFrames(base, origin.frame),
      mergeFrames(base, state),
    );
    const authored = this.presentation.transitions?.find(
      (t) => t.from === prior && t.to === id,
    )?.clips;
    const plan = authored ?? defaultTransition(current, final);
    const adapted = fromAppearance(plan, current);
    const compiled = compileMotion(adapted, current);
    assertDestination(compiled, final);
    checkSamples(compiled, final, this.options.check);
    return { adapted, current, compiled };
  }
  private play(
    id: string,
    state: MotionFrame,
    prepared: {
      adapted: MotionPlan;
      current: MotionFrame;
      compiled: ReturnType<typeof compileMotion>;
    },
  ): void {
    const { adapted, current, compiled } = prepared,
      lanes = compiled.lanes;
    this.timeline?.dispose();
    this.muted.clear();
    this.state = id;
    this.timeline = this.owner.compose(adapted, {
      baseline: current,
      apply: (frame) => {
        if (this.timeline?.progress() === 1) {
          this.apply(state);
          return;
        }
        const pose: Record<string, Record<string, (typeof frame)[string][string]>> = {};
        for (const lane of lanes)
          if (!this.muted.has(lane.target)) {
            const p = pose[lane.target] ?? {};
            p[lane.property] = frame[lane.target]?.[lane.property] ?? 0;
            pose[lane.target] = p;
          }
        this.apply(mergeFrames(state, pose));
      },
    });
    this.timeline.play();
  }
  /** Yield the whole object's visual tracks to a gesture until the next requested state. */
  relinquish(id: string, properties: readonly string[] = []): void {
    const frozen = Object.fromEntries(
      Object.entries(this.current[id] ?? {}).filter(([key]) => !properties.includes(key)),
    );
    this.muted.set(id, immutable(frozen));
    this.apply(this.current);
  }
  fromAppearance(frame: MotionFrame, state?: string): void {
    this.current = immutable(frame);
    if (state) this.state = state;
  }
  override(id: string, properties: MotionFrame[string]): void {
    this.muted.set(id, immutable(properties));
    this.apply({ ...this.current, [id]: properties });
  }
  seek(progress: number): void {
    this.timeline?.seek(progress);
  }
  reverse(): void {
    this.timeline?.reverse();
  }
  pause(): void {
    this.owner.pause();
  }
  resume(): void {
    this.owner.resume();
  }
  dispose(): void {
    this.disposed = true;
    this.timeline?.dispose();
    this.owner.dispose();
  }
  private apply(pose: MotionFrame): void {
    const filtered: Record<string, MotionFrame[string]> = { ...pose };
    for (const [id, frozen] of this.muted) filtered[id] = frozen;
    this.current = immutable(filtered);
    this.options.apply(this.current);
  }
  private cut(id: string, state: MotionFrame): void {
    assertOrientations(state);
    this.options.check?.(state);
    this.timeline?.dispose();
    this.timeline = undefined;
    this.muted.clear();
    this.state = id;
    this.apply(state);
  }
}
function checkSamples(
  compiled: ReturnType<typeof compileMotion>,
  state: MotionFrame,
  check: ((pose: MotionFrame) => void) | undefined,
): void {
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const sampled = sampleMotion(compiled, compiled.duration * progress),
      lanes: Record<string, Record<string, MotionValue>> = {};
    for (const { target, property } of compiled.lanes) {
      const props = lanes[target] ?? {};
      const value = sampled[target]?.[property];
      if (value !== undefined) props[property] = value;
      lanes[target] = props;
    }
    const pose = mergeFrames(state, lanes);
    Object.values(pose).forEach(validatePose);
    check?.(pose);
  }
}
function assertDestination(compiled: ReturnType<typeof compileMotion>, final: MotionFrame): void {
  const frame = sampleMotion(compiled, compiled.duration);
  assertOrientations(frame);
  for (const { target, property } of compiled.lanes) {
    const actual = frame[target]?.[property],
      expected = final[target]?.[property];
    if (actual === undefined || expected === undefined || !sameEndpoint(property, actual, expected))
      throw new Error(`choreography does not reach its absolute state: ${target}.${property}`);
  }
}
function defaultTransition(from: MotionFrame, to: MotionFrame): MotionPlan {
  return parallel(
    ...Object.entries(to).flatMap(([target, props]) =>
      Object.entries(props)
        .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(from[target]?.[key]))
        .map(([property, value]) =>
          tween({
            target,
            property,
            to: value,
            duration: 650,
            ...(property === "quaternion" ? { interpolation: "quaternion" } : {}),
          }),
        ),
    ),
  );
}
/** Rebase the earliest scheduled writer, independent of declaration order. */
function fromAppearance(plan: MotionPlan, current: MotionFrame): MotionPlan {
  const first = new Map<string, { start: number; plan: MotionPlan }>();
  scheduled(plan, 0, first);
  const replace = (clip: MotionPlan): MotionPlan => {
    if (clip.kind === "tween") {
      const origin = current[clip.target]?.[clip.property];
      const entry = first.get(`${clip.target}.${clip.property}`);
      const interpolation = cameraInterpolation(clip);
      const adapted =
        entry?.plan === clip && origin !== undefined ? { ...clip, from: origin } : clip;
      return interpolation ? { ...adapted, interpolation } : adapted;
    }
    return "clips" in clip ? { ...clip, clips: clip.clips.map(replace) } : clip;
  };
  return replace(plan);
}
function cameraInterpolation(clip: Extract<MotionPlan, { kind: "tween" }>) {
  if (clip.property === "quaternion") return "quaternion" as const;
  if (clip.target.startsWith("_camera.") && ["scaleX", "distance"].includes(clip.property))
    return "positive" as const;
  return clip.interpolation;
}
function scheduled(
  plan: MotionPlan,
  start: number,
  first: Map<string, { start: number; plan: MotionPlan }>,
): number {
  if (plan.kind === "marker") return 0;
  if (plan.kind === "pause") return plan.duration;
  if (plan.kind === "tween") {
    const key = `${plan.target}.${plan.property}`,
      old = first.get(key);
    if (!old || start < old.start) first.set(key, { start, plan });
    return plan.duration;
  }
  let cursor = 0,
    end = 0;
  for (const child of plan.clips) {
    const offset = plan.kind === "parallel" ? 0 : cursor;
    const duration = scheduled(child, start + offset, first);
    end = Math.max(end, offset + duration);
    cursor += plan.kind === "stagger" ? (plan.delay ?? 0) : duration;
  }
  return end;
}

function sameEndpoint(property: string, a: MotionValue, b: MotionValue): boolean {
  if (property !== "quaternion" || !Array.isArray(a) || !Array.isArray(b))
    return JSON.stringify(a) === JSON.stringify(b);
  const x = normalizeQuaternion(a as number[]),
    y = normalizeQuaternion(b as number[]),
    dot = x.reduce((sum, v, i) => sum + v * (y[i] ?? 0), 0);
  return Math.abs(Math.abs(dot) - 1) < 1e-9;
}
