// Trailing debounce with an injectable timer, so a drag sends one update and tests run without real time.

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const REAL_TIMERS: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export interface Debounced<A extends unknown[]> {
  (...args: A): void;
  /** Runs the pending call now, if any. */
  flush(): void;
  cancel(): void;
}

/** Calls `fn` with the latest arguments once `ms` have passed without a new call. */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  ms: number,
  timers: Timers = REAL_TIMERS,
): Debounced<A> {
  let handle: unknown;
  let pending: A | undefined;
  const run = (): void => {
    const args = pending;
    pending = undefined;
    handle = undefined;
    if (args) fn(...args);
  };
  const debounced = (...args: A): void => {
    pending = args;
    if (handle !== undefined) timers.clear(handle);
    handle = timers.set(run, ms);
  };
  debounced.flush = (): void => {
    if (handle !== undefined) timers.clear(handle);
    run();
  };
  debounced.cancel = (): void => {
    if (handle !== undefined) timers.clear(handle);
    handle = undefined;
    pending = undefined;
  };
  return debounced;
}
