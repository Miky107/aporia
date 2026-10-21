import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeCursor } from "../../domain/cursor.js";
import type { TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson, type JsonResult } from "../../test-support/http.js";
import {
  browser,
  cookieFor,
  createThread,
  FOREIGN_LEARNER,
  readErasure,
  requestAccountErasure,
  requestErasure,
  setup,
  shutdownApps,
  START,
} from "./erasure.harness.js";

afterEach(shutdownApps);

describe("GET /v1/me/erase/{erasureId}", () => {
  it("is visible to its owner and answers 404 to another learner and to unknown ids", async () => {
    const testApp = setup();
    const erasureId = await requestAccountErasure(testApp);
    const owner = await readErasure(testApp, await cookieFor(testApp), erasureId);
    expect(owner.status).toBe(200);
    expect(bodyOf(owner)).toMatchObject({ id: erasureId, status: "pending" });
    const foreign = await sendJson(testApp.app, {
      method: "GET",
      path: `/v1/me/erase/${erasureId}`,
      as: FOREIGN_LEARNER,
    });
    expect(foreign.status).toBe(404);
    const unknown = await readErasure(
      testApp,
      await cookieFor(testApp),
      "00000000-0000-4000-8000-000000000000",
    );
    expect(unknown.status).toBe(404);
  });
});

function listErasures(testApp: TestApp, cookie: string, query = ""): Promise<JsonResult> {
  return sendJson(testApp.app, {
    method: "GET",
    path: `/v1/me/erase${query}`,
    anonymous: true,
    headers: browser(cookie),
  });
}

function idsOf(res: JsonResult): string[] {
  const items = bodyOf(res)["items"];
  return Array.isArray(items) ? items.map((item) => String((item as { id: unknown }).id)) : [];
}

describe("GET /v1/me/erase", () => {
  it("lists the caller's erasures newest first, a page at a time, each erasure once", async () => {
    const testApp = setup();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    const cookie = await cookieFor(testApp);
    const ids: string[] = [];
    for (let step = 0; step < 3; step += 1) {
      vi.setSystemTime(new Date(START.getTime() + step * 1000));
      const thread = await createThread(testApp);
      const res = await requestErasure(testApp, cookie, { scope: "thread", threadId: thread });
      expect(res.status).toBe(202);
      ids.push(String(bodyOf(res)["id"]));
    }
    const first = await listErasures(testApp, cookie, "?limit=2");
    expect(first.status).toBe(200);
    expect(idsOf(first)).toEqual([ids[2], ids[1]]);
    const second = await listErasures(
      testApp,
      cookie,
      `?limit=2&cursor=${String(bodyOf(first)["nextCursor"])}`,
    );
    expect(idsOf(second)).toEqual([ids[0]]);
    expect(bodyOf(second)["nextCursor"]).toBeNull();
  });

  it("shows each caller only their own erasures", async () => {
    const testApp = setup();
    const foreignCookie = await cookieFor(testApp, FOREIGN_LEARNER);
    const foreignThread = await createThread(testApp, FOREIGN_LEARNER);
    expect(
      (await requestErasure(testApp, foreignCookie, { scope: "thread", threadId: foreignThread }))
        .status,
    ).toBe(202);
    const ownCookie = await cookieFor(testApp);
    expect(idsOf(await listErasures(testApp, ownCookie))).toEqual([]);
    expect(idsOf(await listErasures(testApp, foreignCookie))).toHaveLength(1);
  });

  it("refuses an anonymous caller, a bad limit, and a cursor that names a non-uuid id", async () => {
    const testApp = setup();
    const anonymous = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/me/erase",
      anonymous: true,
    });
    expect(anonymous.status).toBe(401);
    const cookie = await cookieFor(testApp);
    expect((await listErasures(testApp, cookie, "?limit=0")).status).toBe(400);
    expect((await listErasures(testApp, cookie, "?limit=201")).status).toBe(400);
    const nonUuid = encodeCursor({ createdAt: START, id: "not-a-uuid" });
    expect((await listErasures(testApp, cookie, `?cursor=${nonUuid}`)).status).toBe(422);
  });
});
