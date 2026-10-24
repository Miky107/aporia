import type { CompiledMotion, MotionFrame, Track } from "./plan.js";
import { sampleMotion, trackValue } from "./sample.js";
import { immutable } from "./immutable.js";

interface Event {
  readonly at: number;
  readonly start: boolean;
  readonly track: Track;
}
export interface MotionCursor {
  sample(milliseconds: number): MotionFrame;
  readonly activeCount: number;
}

/** Forward playback visits boundary events and active tracks only. Backward seeks reconstruct. */
export function motionCursor(motion: CompiledMotion): MotionCursor {
  const tracks = motion.lanes.flatMap((lane) => lane.tracks);
  const events = tracks
    .flatMap((track): Event[] => [
      { at: track.start, start: true, track },
      ...(track.duration ? [{ at: track.end, start: false, track }] : []),
    ])
    .toSorted((a, b) => a.at - b.at || Number(a.start) - Number(b.start));
  let at = -Infinity,
    next = 0,
    frame: MotionFrame = {};
  const emptyChanges = (): Record<string, Record<string, Track["to"]>> =>
    Object.create(null) as Record<string, Record<string, Track["to"]>>;
  let changes = emptyChanges();
  const active = new Set<Track>();
  const write = (track: Track, ms: number): void => {
    const value = trackValue(track, ms);
    changes[track.target] = {
      ...frame[track.target],
      ...changes[track.target],
      [track.property]: value,
    };
  };
  const reset = (ms: number): void => {
    frame = sampleMotion(motion, ms);
    active.clear();
    tracks.filter((t) => t.start <= ms && t.end > ms).forEach((t) => active.add(t));
    next = events.findIndex((e) => e.at > ms);
    if (next < 0) next = events.length;
  };
  const advance = (ms: number): void => {
    changes = emptyChanges();
    while (next < events.length && (events[next]?.at ?? Infinity) <= ms) {
      const event = events[next++] as Event;
      if (event.start && event.track.duration) active.add(event.track);
      else {
        active.delete(event.track);
        write(event.track, event.at);
      }
    }
    active.forEach((track) => {
      write(track, ms);
    });
    if (Object.keys(changes).length) frame = immutable({ ...frame, ...changes });
  };
  return {
    get activeCount() {
      return active.size;
    },
    sample(milliseconds) {
      if (!Number.isFinite(milliseconds)) throw new Error("invalid motion sample time");
      const ms = Math.max(0, Math.min(motion.duration, milliseconds));
      if (ms < at || at === -Infinity) reset(ms);
      else advance(ms);
      at = ms;
      return frame;
    },
  };
}
