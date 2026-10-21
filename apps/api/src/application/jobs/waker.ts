/**
 * Idle wait of the claim loop. `wait` ends after `ms` or on the next `nudge`. A nudge that arrives while the loop is
 * busy is kept, so the following wait returns at once instead of losing the wake-up.
 */
export interface Waker {
  readonly wait: () => Promise<void>;
  readonly nudge: () => void;
}

export function createWaker(ms: number): Waker {
  let pending = false;
  let wakeWait: (() => void) | undefined;
  return {
    wait: () => {
      if (pending) {
        pending = false;
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        const settle = (): void => {
          wakeWait = undefined;
          resolve();
        };
        const timer = setTimeout(settle, ms);
        wakeWait = () => {
          clearTimeout(timer);
          settle();
        };
      });
    },
    nudge: () => {
      if (wakeWait === undefined) pending = true;
      else wakeWait();
    },
  };
}
