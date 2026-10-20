import type { Params } from "../model/types.js";
import type { SimulationSpec } from "../spec-extensions.js";
import { runSimulation } from "./run.js";
import type { Trajectory } from "./types.js";

export { runSimulation } from "./run.js";
export type { Trajectory } from "./types.js";

/** O(1) the named series of a trajectory, if observed. */
export function simulationSeries(traj: Trajectory, name: string): Float64Array | undefined {
  return traj.series[name];
}

/** O(log n) index `lo` of the segment [ts[lo], ts[lo+1]] containing `t` (ts sorted, 0 <= lo < length-1). */
function segmentOf(ts: Float64Array, t: number): number {
  let lo = 0;
  let hi = ts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if ((ts[mid] ?? 0) <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

const at = (values: Float64Array, index: number): number => values[index] ?? Number.NaN;

/** O(log n) linear interpolation of a series at time `t`, clamped to the horizon; NaN for unknown names. */
export function sampleAt(traj: Trajectory, name: string, t: number): number {
  const ts = traj.series["t"];
  const ys = traj.series[name];
  if (!ts || !ys || ts.length < 2) return ys ? at(ys, 0) : Number.NaN;
  const clamped = Math.min(Math.max(t, at(ts, 0)), at(ts, ts.length - 1));
  const lo = Math.min(segmentOf(ts, clamped), ts.length - 2);
  const span = at(ts, lo + 1) - at(ts, lo);
  const y0 = at(ys, lo);
  return span === 0 ? y0 : y0 + ((at(ys, lo + 1) - y0) * (clamped - at(ts, lo))) / span;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function hash53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/** O(size of spec + params) stable cache key, independent of object key order. */
export function simulationKey(sim: SimulationSpec, params: Params): string {
  const text = canonical({ sim, params });
  return `${hash53(text)}-${text.length.toString(16)}`;
}

export interface SimulationCache {
  /** O(1) on a hit, otherwise the cost of `runSimulation`. */
  readonly get: (sim: SimulationSpec, params: Params) => Trajectory;
  readonly size: () => number;
  readonly clear: () => void;
}

/** O(1) bounded least-recently-used cache of trajectories. */
export function createSimulationCache(limit = 16): SimulationCache {
  const store = new Map<string, Trajectory>();
  return {
    get(sim, params) {
      const key = simulationKey(sim, params);
      const hit = store.get(key);
      if (hit) {
        store.delete(key);
        store.set(key, hit);
        return hit;
      }
      const made = runSimulation(sim, params);
      store.set(key, made);
      if (store.size > Math.max(1, limit)) store.delete(store.keys().next().value as string);
      return made;
    },
    size: () => store.size,
    clear: () => {
      store.clear();
    },
  };
}
