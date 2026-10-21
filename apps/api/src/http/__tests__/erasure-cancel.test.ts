import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf } from "../../test-support/http.js";
import {
  cancelErasure,
  cookieFor,
  DAY_MS,
  FOREIGN_LEARNER,
  readErasure,
  requestAccountErasure,
  setup,
  shutdownApps,
  START,
} from "./erasure.harness.js";

afterEach(shutdownApps);

describe("POST /v1/me/erase/{erasureId}/cancel", () => {
  it("cancels inside the grace period through the cancel route", async () => {
    const testApp = setup();
    const erasureId = await requestAccountErasure(testApp);
    const res = await cancelErasure(testApp, await cookieFor(testApp), erasureId);
    expect(res.status).toBe(200);
    expect(bodyOf(res)).toMatchObject({ id: erasureId, status: "cancelled" });
  });

  it("does not cancel on a login during the grace period, and the explicit route still does", async () => {
    const testApp = setup();
    const erasureId = await requestAccountErasure(testApp);
    const afterLogin = await cookieFor(testApp);
    const pending = await readErasure(testApp, afterLogin, erasureId);
    expect(bodyOf(pending)).toMatchObject({ status: "pending" });
    const cancelled = await cancelErasure(testApp, afterLogin, erasureId);
    expect(cancelled.status).toBe(200);
    expect(bodyOf(cancelled)).toMatchObject({ status: "cancelled" });
  });

  it("answers 409 once the erasure is cancelled, and when a cancel is repeated", async () => {
    const testApp = setup();
    const erasureId = await requestAccountErasure(testApp);
    expect((await cancelErasure(testApp, await cookieFor(testApp), erasureId)).status).toBe(200);
    expect((await cancelErasure(testApp, await cookieFor(testApp), erasureId)).status).toBe(409);
  });

  it("answers 409 after the grace period has passed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    const testApp = setup();
    const erasureId = await requestAccountErasure(testApp);
    vi.setSystemTime(new Date(START.getTime() + DAY_MS + 1000));
    const cookie = await cookieFor(testApp);
    const res = await cancelErasure(testApp, cookie, erasureId);
    expect(res.status).toBe(409);
    const still = await readErasure(testApp, cookie, erasureId);
    expect(bodyOf(still)).toMatchObject({ status: "pending" });
  });

  it("answers 404 to another learner, leaving the erasure pending", async () => {
    const testApp = setup();
    const erasureId = await requestAccountErasure(testApp);
    const res = await cancelErasure(testApp, await cookieFor(testApp, FOREIGN_LEARNER), erasureId);
    expect(res.status).toBe(404);
    const owner = await readErasure(testApp, await cookieFor(testApp), erasureId);
    expect(bodyOf(owner)).toMatchObject({ status: "pending" });
  });
});
