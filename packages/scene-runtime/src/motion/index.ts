/** Deterministic motion primitives with an injected clock. */
import { composeMotion, type ComposedTimeline, type ComposeOptions } from "./compose.js";
import type { MotionPlan } from "./plan.js";
export * from "./clips.js";
export { compileMotion } from "./compile.js";
export { parseMotionPlan } from "./parse.js";
export { sampleMotion } from "./sample.js";
export { motionCursor } from "./cursor.js";
export { immutable } from "./immutable.js";
export { mix, quaternionMix, positiveMix } from "./value.js";
export { easingAt } from "./easing.js";
export type * from "./plan.js";
export type { ComposedTimeline, ComposeOptions } from "./compose.js";
export type Numeric = number | readonly Numeric[];
export interface MotionClock {
  now(): number;
  request(callback: () => void): unknown;
  cancel(id: unknown): void;
}
export type Ease = "linear" | "smooth";
export const ease = (t: number, mode: Ease = "smooth"): number =>
  mode === "linear" ? t : t * t * (3 - 2 * t);
function bounded(n: number): number {
  if (!Number.isFinite(n)) throw new Error("motion progress must be finite");
  return Math.min(1, Math.max(0, n));
}
export function interpolate(a: Numeric, b: Numeric, t: number): Numeric {
  const u = bounded(t);
  if (typeof a === "number" && typeof b === "number") {
    if (!Number.isFinite(a) || !Number.isFinite(b))
      throw new Error("motion coordinates must be finite");
    return a + (b - a) * u;
  }
  if (typeof a !== "number" && typeof b !== "number" && a.length === b.length)
    return a.map((v, i) => interpolate(v, b[i] as Numeric, u));
  throw new Error("motion endpoints must have matching numeric topology");
}
function pathLengths(points: readonly (readonly number[])[]): number[] {
  const dimension = points[0]?.length ?? 0;
  if (
    !dimension ||
    points.some((p) => p.length !== dimension || p.some((v) => !Number.isFinite(v)))
  )
    throw new Error("invalid motion coordinates");
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const point = points[i] as readonly number[],
      previous = points[i - 1] as readonly number[];
    distances.push(
      (distances[i - 1] as number) +
        Math.hypot(...point.map((v, k) => v - (previous[k] as number))),
    );
  }
  return distances;
}
/** O((points + samples) × dimension): one monotone pass, preserving endpoints. */
export function samplePath(points: readonly (readonly number[])[], count: number): number[][] {
  if (points.length < 2 || !Number.isInteger(count) || count < 2 || count > 4096)
    throw new Error("invalid motion path");
  const distances = pathLengths(points),
    length = distances.at(-1) as number;
  let end = 1;
  return Array.from({ length: count }, (_, i) => {
    const d = (length * i) / (count - 1);
    while (end < distances.length - 1 && (distances[end] as number) < d) end += 1;
    const lo = distances[end - 1] as number,
      span = (distances[end] as number) - lo;
    return interpolate(
      points[end - 1] as readonly number[],
      points[end] as readonly number[],
      span ? (d - lo) / span : 0,
    ) as number[];
  });
}
export interface Timeline {
  play(options?: { from?: number; to?: number }): void;
  seek(progress: number): void;
  cancel(): void;
  dispose(): void;
  progress(): number;
  pause(): void;
  resume(): void;
}
export interface Motion {
  compose(plan: MotionPlan, options: ComposeOptions): ComposedTimeline;
  timeline(options: TimelineOptions): Timeline;
  cancel(): void;
  pause(): void;
  resume(): void;
  dispose(): void;
}
interface TimelineOptions {
  duration: number;
  apply: (progress: number) => void;
  easing?: Ease;
}
interface MotionOwner {
  readonly clock: MotionClock;
  readonly reduced: boolean;
  readonly isDisposed: () => boolean;
  readonly isPaused: () => boolean;
  readonly activate: (timeline: MotionTimeline) => void;
  readonly release: (timeline: MotionTimeline) => void;
}
/** An owner stops every pending frame on disposal and freezes elapsed time while hidden. */
export function createMotion(clock: MotionClock, reducedMotion = false): Motion {
  const timelines = new Set<MotionTimeline>();
  let disposed = false,
    paused = false;
  const owner: MotionOwner = {
    clock,
    reduced: reducedMotion,
    isDisposed: () => disposed,
    isPaused: () => paused,
    activate: (t) => {
      timelines.add(t);
    },
    release: (t) => {
      timelines.delete(t);
    },
  };
  const motion: Motion = {
    compose: (plan, options) => composeMotion(motion, plan, options),
    timeline(options) {
      if (
        disposed ||
        !Number.isFinite(options.duration) ||
        options.duration < 0 ||
        options.duration > 60000
      )
        throw new Error("invalid motion duration or disposed owner");
      return new MotionTimeline(owner, options);
    },
    cancel() {
      [...timelines].forEach((t) => {
        t.cancel();
      });
    },
    pause() {
      paused = true;
      [...timelines].forEach((t) => {
        t.pause();
      });
    },
    resume() {
      paused = false;
      [...timelines].forEach((t) => {
        t.resume();
      });
    },
    dispose() {
      disposed = true;
      [...timelines].forEach((t) => {
        t.dispose();
      });
      timelines.clear();
    },
  };
  return motion;
}
class MotionTimeline implements Timeline {
  private value = 0;
  private from = 0;
  private to = 1;
  private start = 0;
  private duration = 0;
  private pending: unknown;
  private playing = false;
  private paused = false;
  private disposed = false;
  private pausedAt = 0;
  constructor(
    private readonly owner: MotionOwner,
    private readonly options: TimelineOptions,
  ) {}
  private stop(): void {
    if (this.pending !== undefined) this.owner.clock.cancel(this.pending);
    this.pending = undefined;
  }
  private paint(): void {
    const t = this.duration ? bounded((this.owner.clock.now() - this.start) / this.duration) : 1;
    this.value = this.from + (this.to - this.from) * ease(t, this.options.easing);
    this.options.apply(this.value);
    if (t === 1) {
      this.playing = false;
      this.owner.release(this);
    }
  }
  private readonly tick = (): void => {
    this.pending = undefined;
    if (!this.playing || this.paused || this.disposed || this.owner.isDisposed()) return;
    this.paint();
    this.schedule();
  };
  play({ from, to = 1 }: { from?: number; to?: number } = {}): void {
    if (this.disposed || this.owner.isDisposed()) return;
    if (this.playing && !this.paused) this.paint();
    this.stop();
    this.paused = this.owner.isPaused();
    this.owner.activate(this);
    this.from = from === undefined ? this.value : bounded(from);
    this.to = bounded(to);
    this.start = this.owner.clock.now();
    this.duration = this.options.duration * Math.abs(this.to - this.from);
    this.value = this.from;
    this.playing = true;
    this.pausedAt = this.start;
    if (this.owner.reduced || this.duration === 0) {
      this.value = this.to;
      this.playing = false;
      this.owner.release(this);
      this.options.apply(this.value);
    } else {
      this.options.apply(this.value);
      this.schedule();
    }
  }
  private schedule(): void {
    if (this.playing && !this.paused && !this.owner.isDisposed())
      this.pending = this.owner.clock.request(this.tick);
  }
  seek(progress: number): void {
    if (this.disposed || this.owner.isDisposed()) return;
    this.stop();
    this.playing = false;
    this.owner.release(this);
    this.value = bounded(progress);
    this.options.apply(this.value);
  }
  cancel(): void {
    if (this.disposed || this.owner.isDisposed()) return;
    if (this.playing && !this.paused) this.paint();
    this.stop();
    this.playing = false;
    this.owner.release(this);
  }
  pause(): void {
    if (this.paused || this.disposed) return;
    if (this.playing) this.paint();
    this.stop();
    this.pausedAt = this.owner.clock.now();
    this.paused = true;
  }
  resume(): void {
    if (!this.paused || this.disposed || this.owner.isDisposed() || this.owner.isPaused()) return;
    this.start += this.owner.clock.now() - this.pausedAt;
    this.paused = false;
    if (this.playing) this.pending = this.owner.clock.request(this.tick);
  }
  progress(): number {
    return this.value;
  }
  dispose(): void {
    this.stop();
    this.playing = false;
    this.disposed = true;
    this.owner.release(this);
  }
}
