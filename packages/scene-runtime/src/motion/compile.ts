import {
  MOTION_LIMITS,
  type MotionPlan,
  type MotionFrame,
  type Track,
  type CompiledMotion,
  type Lane,
} from "./plan.js";
import { MotionValueBudget, chargeFrame } from "./budget.js";
import { finiteValue, motionBlend } from "./value.js";
import { immutable } from "./immutable.js";

interface Builder {
  tracks: Track[];
  markers: Record<string, number>;
  count: number;
}
function milliseconds(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > MOTION_LIMITS.duration)
    throw new Error("motion duration outside budget");
  return value;
}
function append(plan: MotionPlan, start: number, b: Builder, depth: number): number {
  if (++b.count > MOTION_LIMITS.clips || depth > MOTION_LIMITS.depth)
    throw new Error("motion plan exceeds compilation budget");
  if (plan.kind === "marker") {
    if (!plan.name || Object.hasOwn(b.markers, plan.name))
      throw new Error("duplicate or empty motion marker");
    b.markers[plan.name] = start;
    return 0;
  }
  if (plan.kind === "tween" || plan.kind === "pause") {
    const duration = milliseconds(plan.duration);
    if (plan.kind === "tween") b.tracks.push({ ...plan, start, end: start + duration });
    return duration;
  }
  return children(plan, start, b, depth);
}
function children(
  plan: Extract<MotionPlan, { clips: unknown }>,
  start: number,
  b: Builder,
  depth: number,
): number {
  let cursor = 0,
    end = 0;
  const delay = milliseconds(plan.delay ?? 0);
  for (const clip of plan.clips) {
    const offset = plan.kind === "parallel" ? 0 : cursor;
    const duration = append(clip, start + offset, b, depth + 1);
    end = Math.max(end, offset + duration);
    cursor += plan.kind === "stagger" ? delay : duration;
  }
  return milliseconds(end);
}
function lanesOf(tracks: readonly Track[], baseline: MotionFrame): Lane[] {
  const targets = new Map<string, Map<string, Track[]>>();
  for (const t of tracks) {
    if (!t.target || !t.property) throw new Error("motion track needs a target and property");
    const properties = targets.get(t.target) ?? new Map<string, Track[]>();
    const values = properties.get(t.property) ?? [];
    values.push(t);
    properties.set(t.property, values);
    targets.set(t.target, properties);
  }
  return [...targets].flatMap(([target, props]) =>
    [...props].map(([property, values]) => ({
      target,
      property,
      tracks: resolveTracks(values, baseline[target]?.[property]),
    })),
  );
}
function resolveTracks(tracks: readonly Track[], initial: Track["from"]): Track[] {
  let value = initial,
    lastEnd = -1;
  return tracks
    .toSorted((a, b) => a.start - b.start)
    .map((t) => {
      if (t.start < lastEnd)
        throw new Error(`conflicting motion writers: ${t.target}.${t.property}`);
      const from = t.from ?? value;
      if (from === undefined || !finiteValue(from) || !finiteValue(t.to))
        throw new Error("invalid motion endpoints");
      const blend = motionBlend(t.interpolation);
      blend(from, t.to, 0);
      lastEnd = t.end;
      // Returning easing clips settle at their initial value rather than at `to`.
      value = t.easing === "thereAndBack" ? from : t.to;
      return { ...t, from };
    });
}
/** O(K log K), resolving each property's absolute endpoints before playback. */
export function compileMotion(plan: MotionPlan, baseline: MotionFrame = {}): CompiledMotion {
  const budget = new MotionValueBudget();
  try {
    chargeFrame(budget, baseline);
  } catch (error) {
    throw new Error(
      `invalid motion baseline: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const builder: Builder = {
    tracks: [],
    markers: Object.create(null) as Record<string, number>,
    count: 0,
  };
  const duration = append(plan, 0, builder, 0);
  for (const track of builder.tracks) {
    budget.identity(track.target);
    budget.identity(track.property);
    if (track.from !== undefined) charge(budget, track.from, "endpoints");
    charge(budget, track.to, "endpoints");
  }
  for (const name of Object.keys(builder.markers)) budget.identity(name);
  const snapshot = structuredClone(baseline);
  return immutable({
    duration,
    baseline: snapshot,
    lanes: lanesOf(structuredClone(builder.tracks), snapshot),
    markers: builder.markers,
  });
}

function charge(budget: MotionValueBudget, value: unknown, context: string): void {
  try {
    budget.consume(value);
  } catch (error) {
    throw new Error(
      `invalid motion ${context}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
