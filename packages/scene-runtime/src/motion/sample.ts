import type { CompiledMotion, Lane, MotionFrame, MotionValue, Track } from "./plan.js";
import { easingAt } from "./easing.js";
import { mix, quaternionMix } from "./value.js";
import { immutable } from "./immutable.js";

/** O(log K) Last started track in one property's ordered lane. */
function started(lane: Lane, time: number): Track | undefined {
  let lo = 0,
    hi = lane.tracks.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((lane.tracks[mid]?.start ?? Infinity) <= time) lo = mid + 1;
    else hi = mid;
  }
  return lane.tracks[lo - 1];
}
export function trackValue(track: Track, time: number): MotionValue {
  const progress = track.duration ? (time - track.start) / track.duration : 1;
  const t = easingAt(track.easing ?? "smooth", progress);
  const blend = track.interpolation === "quaternion" ? quaternionMix : mix;
  return blend(track.from ?? track.to, track.to, t);
}
/** Pure reconstruction: sampling never depends on previous calls or display frequency. */
export function sampleMotion(motion: CompiledMotion, time: number): MotionFrame {
  if (!Number.isFinite(time)) throw new Error("invalid motion sample time");
  const frame = Object.fromEntries(
    Object.entries(motion.baseline).map(([id, p]) => [id, { ...p }]),
  );
  const ms = Math.max(0, Math.min(motion.duration, time));
  for (const lane of motion.lanes) {
    const track = started(lane, ms);
    const value = track
      ? trackValue(track, ms)
      : (motion.baseline[lane.target]?.[lane.property] ?? lane.tracks[0]?.from);
    if (value !== undefined)
      Object.defineProperty(frame, lane.target, {
        value: { ...frame[lane.target], [lane.property]: value },
        enumerable: true,
        configurable: true,
      });
  }
  return immutable(frame);
}
