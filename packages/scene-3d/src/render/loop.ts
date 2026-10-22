/** Runs one callback per scheduled frame and returns the function that cancels it. */
export type Schedule = (callback: () => void) => () => void;

export interface Loop {
  /** Asks for a frame; a request while one is already pending does nothing. */
  request(): void;
  /** Cancels any pending frame; later requests are ignored. */
  stop(): void;
}

/**
 * O(1) On-demand frame loop. `frame` draws and returns true while it still has motion to show, so the loop keeps
 * scheduling itself only while the camera is moving and otherwise stays idle until the next request.
 */
export function createLoop(schedule: Schedule, frame: () => boolean): Loop {
  let cancel: (() => void) | undefined;
  let stopped = false;

  function request(): void {
    if (stopped || cancel !== undefined) return;
    cancel = schedule(tick);
  }
  function tick(): void {
    cancel = undefined;
    if (!stopped && frame()) request();
  }

  return {
    request,
    stop: () => {
      stopped = true;
      cancel?.();
      cancel = undefined;
    },
  };
}
