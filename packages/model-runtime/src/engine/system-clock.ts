import type { Clock } from "../ports/clock.js";

/** Wall clock; `sleep` never rejects and wakes immediately when the signal fires. */
export const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms, signal) =>
    new Promise((resolve) => {
      if (signal?.aborted) {
        resolve("aborted");
        return;
      }
      const onAbort = (): void => {
        clearTimeout(timer);
        resolve("aborted");
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve("elapsed");
      }, ms);
      signal?.addEventListener("abort", onAbort, { once: true });
    }),
};
