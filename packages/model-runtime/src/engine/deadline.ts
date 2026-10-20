import { DEFAULT_TIMEOUT_SCALE } from "../registry/catalog-schema.js";
import type { Clock } from "../ports/clock.js";

export interface Deadline {
  readonly at: number;
  remaining(): number;
}

export const createDeadline = (clock: Clock, timeoutMs: number): Deadline => {
  const at = clock.now() + timeoutMs;
  return { at, remaining: () => at - clock.now() };
};

/** A timeout stretched by a profile's latency scale, in whole milliseconds. */
export const scaleTimeout = (ms: number, scale: number): number => Math.round(ms * scale);

/** The latency scale of a catalog; a catalog without one (built before the field existed) runs at the default scale. */
export const timeoutScaleOf = (catalog: { readonly timeoutScale?: number }): number => catalog.timeoutScale ?? DEFAULT_TIMEOUT_SCALE;

export type Pulled<T> =
  | { readonly kind: "item"; readonly result: IteratorResult<T> }
  | { readonly kind: "timeout" }
  | { readonly kind: "aborted" };

/**
 * Awaits the next item with a timeout and an abort signal. The timer is always cancelled
 * afterwards, so no timer outlives the pull.
 */
export async function pullWithin<T>(it: AsyncIterator<T>, ms: number, clock: Clock, signal: AbortSignal): Promise<Pulled<T>> {
  const timerStop = new AbortController();
  const sleepSignal = AbortSignal.any([timerStop.signal, signal]);
  const next = it.next().then((result): Pulled<T> => ({ kind: "item", result }));
  const timer = clock.sleep(Math.max(0, ms), sleepSignal).then((r): Pulled<T> => (r === "elapsed" ? { kind: "timeout" } : { kind: "aborted" }));
  const first = await Promise.race([next, timer]);
  timerStop.abort();
  return first;
}
