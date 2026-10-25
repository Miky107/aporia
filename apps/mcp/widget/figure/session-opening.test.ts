import { expect, it, vi } from "vitest";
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
