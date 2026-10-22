/** Deterministic motion primitives with an injected clock. */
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
/** Resamples a polyline by arc length, preserving endpoints. */
export function samplePath(points: readonly (readonly number[])[], count: number): number[][] {
  if (points.length < 2 || !Number.isInteger(count) || count < 2 || count > 4096)
    throw new Error("invalid motion path");
  const distances = pathLengths(points),
    length = distances.at(-1) as number;
  return Array.from({ length: count }, (_, i) => {
    const d = (length * i) / (count - 1),
      end = Math.max(
        1,
        distances.findIndex((v) => v >= d),
      );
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
}
export interface Motion {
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
/** An owner stops every pending frame on disposal and freezes elapsed time while hidden. */
export function createMotion(clock: MotionClock, reducedMotion = false): Motion {
  const timelines = new Set<MotionTimeline>();
  let disposed = false,
    paused = false;
  return {
    timeline(options) {
      if (
        disposed ||
        !Number.isFinite(options.duration) ||
        options.duration < 0 ||
        options.duration > 60000
      )
        throw new Error("invalid motion duration or disposed owner");
      const timeline = new MotionTimeline(clock, options, reducedMotion, (t) => {
        timelines.delete(t);
      });
      timelines.add(timeline);
      if (paused) timeline.pause();
      return timeline;
    },
    cancel() {
      timelines.forEach((t) => {
        t.cancel();
      });
    },
    pause() {
      paused = true;
      timelines.forEach((t) => {
        t.pause();
      });
    },
    resume() {
      paused = false;
      timelines.forEach((t) => {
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
    private readonly clock: MotionClock,
    private readonly options: TimelineOptions,
    private readonly reduced: boolean,
    private readonly release: (t: MotionTimeline) => void,
  ) {}
  private stop(): void {
    if (this.pending !== undefined) this.clock.cancel(this.pending);
    this.pending = undefined;
  }
  private paint(): void {
    const t = this.duration ? bounded((this.clock.now() - this.start) / this.duration) : 1;
    this.value = this.from + (this.to - this.from) * ease(t, this.options.easing);
    this.options.apply(this.value);
    if (t === 1) this.playing = false;
  }
  private readonly tick = (): void => {
    this.pending = undefined;
    if (!this.playing || this.paused || this.disposed) return;
    this.paint();
    if (this.value !== this.to) this.pending = this.clock.request(this.tick);
  };
  play({ from, to = 1 }: { from?: number; to?: number } = {}): void {
    if (this.disposed) return;
    if (this.playing && !this.paused) this.paint();
    this.stop();
    this.from = from === undefined ? this.value : bounded(from);
    this.to = bounded(to);
    this.start = this.clock.now();
    this.duration = this.options.duration * Math.abs(this.to - this.from);
    this.value = this.from;
    this.playing = true;
    this.pausedAt = this.start;
    if (this.reduced || this.duration === 0) {
      this.value = this.to;
      this.playing = false;
      this.options.apply(this.value);
    } else {
      this.options.apply(this.value);
      if (!this.paused) this.pending = this.clock.request(this.tick);
    }
  }
  seek(progress: number): void {
    if (this.disposed) return;
    this.stop();
    this.playing = false;
    this.value = bounded(progress);
    this.options.apply(this.value);
  }
  cancel(): void {
    if (this.disposed) return;
    if (this.playing && !this.paused) this.paint();
    this.stop();
    this.playing = false;
  }
  pause(): void {
    if (this.paused || this.disposed) return;
    if (this.playing) this.paint();
    this.stop();
    this.pausedAt = this.clock.now();
    this.paused = true;
  }
  resume(): void {
    if (!this.paused || this.disposed) return;
    this.start += this.clock.now() - this.pausedAt;
    this.paused = false;
    if (this.playing) this.pending = this.clock.request(this.tick);
  }
  progress(): number {
    return this.value;
  }
  dispose(): void {
    this.stop();
    this.playing = false;
    this.disposed = true;
    this.release(this);
  }
}
