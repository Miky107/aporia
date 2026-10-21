import { useEffect, useRef } from "react";

export const DEFAULT_POLL_MS = 2000;

/**
 * Calls `tick` every `intervalMs` while `active` is true, waiting for each call to settle before scheduling the next.
 * Stops on unmount or when `active` turns false. The latest `tick` is always used, so callers need not memoize it.
 */
export function usePolling(
  tick: () => Promise<void>,
  active: boolean,
  intervalMs: number = DEFAULT_POLL_MS,
): void {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async (): Promise<void> => {
      try {
        await latest.current();
      } catch {
        // A failed tick is the caller's to report; polling carries on.
      }
      if (!stopped) {
        timer = setTimeout(() => void run(), intervalMs);
      }
    };
    timer = setTimeout(() => void run(), intervalMs);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, intervalMs]);
}
