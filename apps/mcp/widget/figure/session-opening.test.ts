import { afterEach, expect, it, vi } from "vitest";
import { SessionOpening } from "./session-opening.js";
import type { PreparedSession } from "./prepare-session.js";
import type { SessionOptions } from "./session.js";
import { INITIAL } from "./state/machine.js";
it("publishes only the latest preparation and disposes stale work and cancelled requests", async () => {
  const ready = vi.fn(),
    failed = vi.fn();
  const pending: ((prepared: PreparedSession) => void)[] = [];
  const opening = new SessionOpening(
    { ready, failed },
    () =>
      new Promise((resolve) => {
        pending.push(resolve);
      }),
  );
  const start = (key: string) => {
    opening.start({ key, model: INITIAL, view: {}, height: 300 }, {} as SessionOptions);
  };
  const old = { dispose: vi.fn() } as unknown as PreparedSession;
  const latest = { dispose: vi.fn() } as unknown as PreparedSession;
  start("old");
  start("new");
  pending[0]?.(old);
  await Promise.resolve();
  expect(old.dispose).toHaveBeenCalledOnce();
  expect(ready).not.toHaveBeenCalled();
  pending[1]?.(latest);
  await Promise.resolve();
  expect(ready).toHaveBeenCalledWith(latest, expect.objectContaining({ key: "new" }));
  start("cancelled");
  opening.cancel();
  pending[2]?.(old);
  await Promise.resolve();
  expect(old.dispose).toHaveBeenCalledTimes(2);
  expect(failed).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.useRealTimers();
});
it("aborts obsolete work, bounds waiting and never aborts an already published session", async () => {
  vi.useFakeTimers();
  const pending: { resolve: (value: PreparedSession) => void; signal: AbortSignal | undefined }[] =
    [];
  const ready = vi.fn(() => {
      opening.cancel();
    }),
    failed = vi.fn();
  const opening = new SessionOpening(
    { ready, failed },
    (options) =>
      new Promise((resolve) => {
        pending.push({ resolve, signal: options.signal });
      }),
  );
  const start = (key: string) => {
    opening.start({ key, model: INITIAL, view: {}, height: 300 }, {} as SessionOptions);
  };
  start("old");
  start("latest");
  expect(pending[0]?.signal?.aborted).toBe(true);
  const latest = { dispose: vi.fn() } as unknown as PreparedSession;
  pending[1]?.resolve(latest);
  await Promise.resolve();
  expect(ready).toHaveBeenCalledOnce();
  expect(pending[1]?.signal?.aborted).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  start("hanging");
  await vi.advanceTimersByTimeAsync(30000);
  expect(pending[2]?.signal?.aborted).toBe(true);
  expect(failed).toHaveBeenCalledOnce();
  expect(opening.pending).toBeUndefined();
  pending[2]?.resolve(latest);
  await Promise.resolve();
  expect(latest.dispose).toHaveBeenCalledOnce();
  expect(ready).toHaveBeenCalledOnce();
});
