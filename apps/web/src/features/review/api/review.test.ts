import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "../../session/api/http";
import { answerReview, getNextReview, getReviewPage, getReviewSummary } from "./review";

const ITEM_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d";

const MOMENT_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2e";

const REVIEW_ITEM = {
  itemId: ITEM_ID,
  momentId: MOMENT_ID,
  conceptLabel: "Area under a curve",
  text: "What does the area under the curve approximate?",
  dueAt: NOW,
};

const REPLY = {
  itemId: ITEM_ID,
  reply: "Look at what happens to the rectangles as they get thinner.",
  mode: "follow_up",
  nextDueAt: NOW,
};

describe("getNextReview", () => {
  it("gets the next due item with credentials included and returns it validated", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, REVIEW_ITEM));
    const item = await getNextReview(fetchImpl);
    expect(item?.itemId).toBe(ITEM_ID);
    expect(sent).toEqual([
      { url: "/api/v1/review/next", method: "GET", body: undefined, credentials: "include" },
    ]);
  });

  it("resolves to null on 204 without reading a body", async () => {
    const { fetchImpl } = fetchSpy(new Response(null, { status: 204 }));
    await expect(getNextReview(fetchImpl)).resolves.toBeNull();
  });

  it("rejects a 200 body that does not match the review item schema", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, { id: "no-es-uuid" }));
    await expect(getNextReview(fetchImpl)).rejects.toThrow();
  });

  it("rejects any other status as ApiError", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(500, {}));
    await expect(getNextReview(fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });
});

describe("answerReview", () => {
  it("posts the answer to the item's path and returns the validated reply", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, REPLY));
    const reply = await answerReview(ITEM_ID, "the area of the rectangles", fetchImpl);
    expect(reply.itemId).toBe(ITEM_ID);
    expect(sent).toEqual([
      {
        url: `/api/v1/review/${ITEM_ID}/answer`,
        method: "POST",
        body: { answer: "the area of the rectangles" },
        credentials: "include",
      },
    ]);
  });

  it("maps a 404 for an unknown item to ApiError", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, {}));
    await expect(answerReview(ITEM_ID, "x", fetchImpl)).rejects.toMatchObject({ status: 404 });
  });

  it("maps a 409 for an item that is not prepared yet to ApiError with its problem code", async () => {
    const problem = { type: "https://aporia.dev/problems/not-prepared", title: "Not prepared" };
    const { fetchImpl } = fetchSpy(jsonResponse(409, problem));
    const error: unknown = await answerReview(ITEM_ID, "x", fetchImpl).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: "not-prepared" });
  });

  it("refuses an empty answer before calling the API", () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, REPLY));
    expect(() => answerReview(ITEM_ID, "", fetchImpl)).toThrow();
    expect(sent).toHaveLength(0);
  });

  it("rejects a reply that does not match the reply schema", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, { itemId: ITEM_ID, reply: "" }));
    await expect(answerReview(ITEM_ID, "x", fetchImpl)).rejects.toThrow();
  });
});

describe("getReviewSummary", () => {
  it("gets the due count and the next due time", async () => {
    const body = { dueCount: 3, challengeDueCount: 1, nextDueAt: null };
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, body));
    const summary = await getReviewSummary(fetchImpl);
    expect(summary).toEqual(body);
    expect(sent).toEqual([
      { url: "/api/v1/review/summary", method: "GET", body: undefined, credentials: "include" },
    ]);
  });

  it("rejects a negative due count", async () => {
    const body = { dueCount: -1, challengeDueCount: 0, nextDueAt: null };
    const { fetchImpl } = fetchSpy(jsonResponse(200, body));
    await expect(getReviewSummary(fetchImpl)).rejects.toThrow();
  });
});

describe("getReviewPage", () => {
  const LINE = { ...REVIEW_ITEM, threadId: THREAD_ID };

  it("lists due prompts across threads, each with its thread", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { items: [LINE], nextCursor: null }));
    const page = await getReviewPage({}, fetchImpl);
    expect(page.items[0]?.threadId).toBe(THREAD_ID);
    expect(sent[0]?.url).toBe("/api/v1/notebook/review");
  });

  it("sends the limit and cursor as query parameters", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { items: [], nextCursor: null }));
    await getReviewPage({ limit: 20, cursor: "abc" }, fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/notebook/review?limit=20&cursor=abc");
  });

  it("rejects a line without its thread", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, { items: [REVIEW_ITEM], nextCursor: null }));
    await expect(getReviewPage({}, fetchImpl)).rejects.toThrow();
  });
});
