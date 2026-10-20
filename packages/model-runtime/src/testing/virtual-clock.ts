import type { Clock } from "../ports/clock.js";

export interface VirtualClock extends Clock {
  /** Moves time to the earliest pending timer and fires it; `false` when no timer is pending. */
  advanceToNext(): Promise<boolean>;
  advance(ms: number): Promise<void>;
  readonly pending: number;
}

interface Timer { readonly at: number; readonly wake: (r: "elapsed" | "aborted") => void; done: boolean }

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Deterministic clock: time only moves when a test (or `drive`) says so. */
export function createVirtualClock(start = 0): VirtualClock {
  let current = start;
  const timers = new Set<Timer>();
  const earliest = (): Timer | undefined => [...timers].sort((a, b) => a.at - b.at)[0];
  const fire = async (t: Timer): Promise<void> => {
    timers.delete(t);
    t.done = true;
    current = Math.max(current, t.at);
    t.wake("elapsed");
    await flush();
  };
  return {
    now: () => current,
    get pending() {
      return timers.size;
    },
    sleep: (ms, signal) =>
      new Promise((resolve) => {
        if (signal?.aborted) {
          resolve("aborted");
          return;
        }
        const timer: Timer = { at: current + ms, wake: resolve, done: false };
        timers.add(timer);
        signal?.addEventListener(
          "abort",
          () => {
            if (timer.done) return;
            timers.delete(timer);
            timer.done = true;
            resolve("aborted");
          },
          { once: true },
        );
      }),
    advanceToNext: async () => {
      const next = earliest();
      if (!next) return false;
      await fire(next);
      return true;
    },
    advance: async (ms) => {
      const target = current + ms;
      for (let t = earliest(); t && t.at <= target; t = earliest()) await fire(t);
      current = target;
      await flush();
    },
  };
}

/** Awaits `work` while jumping the virtual clock from timer to timer; fails fast on a true deadlock. */
export async function drive<T>(clock: VirtualClock, work: Promise<T>): Promise<T> {
  const state = { settled: false };
  const mark = (): void => {
    state.settled = true;
  };
  void work.then(mark, mark);
  let idle = 0;
  for (;;) {
    await flush();
    if (state.settled) return work;
    idle = (await clock.advanceToNext()) ? 0 : idle + 1;
    if (idle > 20) throw new Error("drive(): no pending timers and the work did not settle");
  }
}
