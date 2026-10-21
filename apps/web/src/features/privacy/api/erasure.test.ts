import { describe, expect, it } from "vitest";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { cancelErasure, getErasure, listErasures, requestErasure } from "./erasure";
import { PrivacyApiError } from "./http";

const ERASURE_ID = "5a6b7c8d-0000-4000-8000-0000000000e2";

const PENDING = {
  id: ERASURE_ID,
  scope: "thread",
  threadId: THREAD_ID,
  status: "pending",
  requestedAt: NOW,
  graceUntil: "2026-11-03T10:00:00Z",
  completedAt: null,
};

describe("requestErasure", () => {
  it("posts a thread scope with its threadId and returns the scheduled erasure", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(202, PENDING));
    const erasure = await requestErasure({ scope: "thread", threadId: THREAD_ID }, fetchImpl);
    expect(erasure.status).toBe("pending");
    expect(calls).toEqual([
      { url: "/api/v1/me/erase", method: "POST", body: { scope: "thread", threadId: THREAD_ID } },
    ]);
  });

  it("serializes an account scope with no threadId key", async () => {
    const { fetchImpl, calls } = recordingFetch(
      jsonResponse(202, { ...PENDING, scope: "account" }),
    );
    await requestErasure({ scope: "account" }, fetchImpl);
    expect(calls[0]?.body).toStrictEqual({ scope: "account" });
    expect(Object.keys(calls[0]?.body as object)).toEqual(["scope"]);
  });

  it("maps a 409 to a PrivacyApiError with status 409", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(409, {}));
    await expect(requestErasure({ scope: "account" }, fetchImpl)).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe("getErasure", () => {
  it("gets the erasure by its encoded id", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, PENDING));
    const erasure = await getErasure(ERASURE_ID, fetchImpl);
    expect(erasure.graceUntil).toBe("2026-11-03T10:00:00Z");
    expect(calls).toEqual([
      { url: `/api/v1/me/erase/${ERASURE_ID}`, method: "GET", body: undefined },
    ]);
  });

  it("maps a 404 to a PrivacyApiError", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(404, {}));
    await expect(getErasure(ERASURE_ID, fetchImpl)).rejects.toBeInstanceOf(PrivacyApiError);
  });
});

describe("cancelErasure", () => {
  it("posts to the cancel path with no body and returns the cancelled erasure", async () => {
    const { fetchImpl, calls } = recordingFetch(
      jsonResponse(200, { ...PENDING, status: "cancelled" }),
    );
    const erasure = await cancelErasure(ERASURE_ID, fetchImpl);
    expect(erasure.status).toBe("cancelled");
    expect(calls).toEqual([
      { url: `/api/v1/me/erase/${ERASURE_ID}/cancel`, method: "POST", body: undefined },
    ]);
  });

  it("maps a 409 to a PrivacyApiError with status 409", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(409, {}));
    await expect(cancelErasure(ERASURE_ID, fetchImpl)).rejects.toMatchObject({ status: 409 });
  });
});

describe("listErasures", () => {
  it("reads one keyset page with the cursor and the page size", async () => {
    const { fetchImpl, calls } = recordingFetch(
      jsonResponse(200, { items: [PENDING], nextCursor: "c2" }),
    );
    const page = await listErasures({ limit: 5, cursor: "c1" }, fetchImpl);
    expect(page).toEqual({ items: [PENDING], nextCursor: "c2" });
    expect(calls).toEqual([
      { url: "/api/v1/me/erase?limit=5&cursor=c1", method: "GET", body: undefined },
    ]);
  });

  it("asks for the first page with the server's defaults when no page is given", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, { items: [], nextCursor: null }));
    await expect(listErasures({}, fetchImpl)).resolves.toEqual({ items: [], nextCursor: null });
    expect(calls[0]?.url).toBe("/api/v1/me/erase");
  });
});
