// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { Timers } from "../../shared/debounce.js";
import {
  FAST_MS,
  LivePoll,
  MAX_FAILURES,
  pauseAfter,
  PROMPT_MS,
  QUIET_MS,
  SLOW_MS,
  bindWake,
} from "./poll.js";

/** Manual timers: `run()` fires the pending callback and returns its pause. */
function manual(): Timers & { pending: () => number | undefined; run: () => Promise<void> } {
  let job: { fn: () => void; ms: number } | undefined;
  return {
    set: (fn, ms) => {
      job = { fn, ms };
      return job;
    },
    clear: (h) => {
      if (h === job) job = undefined;
    },
    pending: () => job?.ms,
    run: async () => {
      const j = job;
      job = undefined;
      j?.fn();
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

describe("live poll", () => {
  it("backs off after two quiet minutes", () => {
    expect(pauseAfter(0)).toBe(FAST_MS);
    expect(pauseAfter(QUIET_MS)).toBe(SLOW_MS);
  });

  it("reads while visible, slows when quiet, speeds up on a change", async () => {
    const timers = manual();
    let clock = 0;
    let changed = false;
    const read = vi.fn(() => Promise.resolve(changed));
    const poll = new LivePoll({ timers, now: () => clock, visible: () => true, read });
    poll.start();
    expect(timers.pending()).toBe(FAST_MS);
    clock = QUIET_MS + 1;
    await timers.run();
    expect(read).toHaveBeenCalledTimes(1);
    expect(timers.pending()).toBe(SLOW_MS);
    changed = true;
    await timers.run();
    expect(timers.pending()).toBe(FAST_MS);
  });

  it("does not schedule while hidden, reads at once when nudged, and stops for good", async () => {
    const timers = manual();
    let visible = false;
    const read = vi.fn(() => Promise.resolve(false));
    const poll = new LivePoll({ timers, now: () => 0, visible: () => visible, read });
    poll.start();
    expect(timers.pending()).toBeUndefined();
    poll.nudge();
    expect(read).not.toHaveBeenCalled();
    visible = true;
    poll.nudge();
    await Promise.resolve();
    expect(read).toHaveBeenCalledTimes(1);
    poll.stop();
    expect(poll.active).toBe(false);
    poll.nudge();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("wakes on focus and visibility, and unbinds", () => {
    const nudge = vi.fn();
    const unbind = bindWake(document, { nudge } as unknown as LivePoll);
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(nudge).toHaveBeenCalledTimes(2);
    unbind();
    window.dispatchEvent(new Event("focus"));
    expect(nudge).toHaveBeenCalledTimes(2);
  });
});

describe("live poll against a host that prompts", () => {
  it("stops after repeated failed reads instead of retrying a denied call", async () => {
    const timers = manual();
    const read = vi.fn(() => Promise.reject(new Error("denied")));
    const poll = new LivePoll({ timers, now: () => 0, visible: () => true, read });
    poll.start();
    for (let i = 0; i < MAX_FAILURES; i += 1) await timers.run();
    expect(read).toHaveBeenCalledTimes(MAX_FAILURES);
    expect(poll.active).toBe(false);
    expect(timers.pending()).toBeUndefined();
  });

  it("stops when a read waited on a person, as an approval prompt does", async () => {
    const timers = manual();
    let clock = 0;
    const read = vi.fn(() => {
      clock += PROMPT_MS;
      return Promise.resolve(false);
    });
    const poll = new LivePoll({ timers, now: () => clock, visible: () => true, read });
    poll.start();
    await timers.run();
    expect(poll.active).toBe(false);
    expect(timers.pending()).toBeUndefined();
  });
});
