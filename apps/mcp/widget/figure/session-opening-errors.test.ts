import { expect, it, vi } from "vitest";
import { SessionOpening } from "./session-opening.js";
import type { PreparedSession } from "./prepare-session.js";
import type { SessionOptions } from "./session.js";
import { INITIAL, type FigureModel } from "./state/machine.js";
import type { ShowMeta } from "../../src/shared/types.js";
const options = {} as SessionOptions;
function model(locale: string, presentation = "start"): FigureModel {
  return {
    ...INITIAL,
    meta: { localization: { locale }, presentation } as ShowMeta,
  };
}
it("refreshes pending state without reusing a candidate from another language", async () => {
  const ready = vi.fn();
  let resolve!: (value: PreparedSession) => void;
  const opening = new SessionOpening(
    { ready, failed: vi.fn() },
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  opening.start({ key: "a", model: model("en"), height: 300, view: {} }, options);
  const latest = model("en", "end");
  expect(opening.updatePending("a", latest)).toBe(true);
  expect(opening.updatePending("a", model("es"))).toBe(false);
  expect(opening.updatePending("b", latest)).toBe(false);
  const prepared = { dispose: vi.fn() } as unknown as PreparedSession;
  resolve(prepared);
  await Promise.resolve();
  expect(ready).toHaveBeenCalledWith(prepared, expect.objectContaining({ model: latest }));
});
it("disposes a failed commit and reports it even when publication cancels its own request", async () => {
  const prepared = { dispose: vi.fn() } as unknown as PreparedSession;
  const failed = vi.fn();
  const opening = new SessionOpening(
    {
      ready: () => {
        opening.cancel();
        throw new Error("Cannot adopt drawing");
      },
      failed,
    },
    () => Promise.resolve(prepared),
  );
  opening.start({ key: "a", model: INITIAL, height: 300, view: {} }, options);
  await Promise.resolve();
  expect(prepared.dispose).toHaveBeenCalledOnce();
  expect(failed).toHaveBeenCalledExactlyOnceWith("Cannot adopt drawing");
});
it("reports preparation failures and ignores failures from superseded requests", async () => {
  const failed = vi.fn();
  const opening = new SessionOpening({ ready: vi.fn(), failed }, () =>
    Promise.reject(new Error("Missing asset")),
  );
  opening.start({ key: "a", model: INITIAL, height: 300, view: {} }, options);
  await Promise.resolve();
  await Promise.resolve();
  expect(failed).toHaveBeenCalledExactlyOnceWith("Missing asset");
  failed.mockClear();
  opening.start({ key: "a", model: INITIAL, height: 300, view: {} }, options);
  opening.cancel();
  await Promise.resolve();
  await Promise.resolve();
  expect(failed).not.toHaveBeenCalled();
});
