import type { Clock } from "@aporia/model-runtime";

/** Real time for runs against a live model. */
export const wallClock: Clock = {
  now: () => Date.now(),
  sleep: (ms, signal) =>
    new Promise((resolve) => {
      const done = (outcome: "elapsed" | "aborted"): void => {
        clearTimeout(timer);
        resolve(outcome);
      };
      const timer = setTimeout(() => {
        done("elapsed");
      }, ms);
      signal?.addEventListener(
        "abort",
        () => {
          done("aborted");
        },
        { once: true },
      );
    }),
};
