import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, SCENE_SPEC, THREAD_ID } from "../../../test/fixtures";
import { listThreadMoments, searchThreads } from "./moments";

const MOMENT = {
  id: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d",
  threadId: THREAD_ID,
  sessionId: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  turnId: "turn-1",
  title: "Rectangles under x²",
  figNumber: 1,
  pinnedName: null,
  createdAt: NOW,
};

const LATEST = { ...MOMENT, spec: SCENE_SPEC, userParams: { n: 4 } };

describe("listThreadMoments", () => {
  it("reads one keyset page with the cursor and the latest figure", async () => {
    const { fetchImpl, sent } = fetchSpy(
      jsonResponse(200, { items: [MOMENT], nextCursor: "c2", latest: LATEST }),
    );
    const list = await listThreadMoments(THREAD_ID, { cursor: "c1" }, fetchImpl);
    expect(list.items).toHaveLength(1);
    expect(list.latest).toMatchObject({ id: MOMENT.id, userParams: { n: 4 } });
    expect(sent[0]?.url).toBe(`/api/v1/threads/${THREAD_ID}/moments?cursor=c1`);
  });

  it("accepts a thread without figures: no latest moment", async () => {
    const { fetchImpl } = fetchSpy(
      jsonResponse(200, { items: [], nextCursor: null, latest: null }),
    );
    await expect(listThreadMoments(THREAD_ID, {}, fetchImpl)).resolves.toEqual({
      items: [],
      nextCursor: null,
      latest: null,
    });
  });

  it("rejects a latest moment that lacks its figure", async () => {
    const { fetchImpl } = fetchSpy(
      jsonResponse(200, { items: [MOMENT], nextCursor: null, latest: MOMENT }),
    );
    await expect(listThreadMoments(THREAD_ID, {}, fetchImpl)).rejects.toThrow();
  });
});

describe("searchThreads", () => {
  it("sends the trimmed query", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, []));
    await searchThreads("  integrals ", fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/threads/search?q=integrals&limit=20");
  });

  it("refuses a blank query without a request", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, []));
    await expect(searchThreads("  ", fetchImpl)).rejects.toThrow();
    expect(sent).toHaveLength(0);
  });
});
