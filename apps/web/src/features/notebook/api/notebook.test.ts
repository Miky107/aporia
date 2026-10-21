import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "../../session/api/http";
import { getNotebook, getReviewNotebook } from "./notebook";

const ITEM_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d";

const REVIEW_LINE = {
  itemId: ITEM_ID,
  text: "What does the area under the curve approximate?",
  dueAt: NOW,
  momentId: null,
  figNumber: 3,
  conceptLabel: null,
};

const CROSS_LINE = {
  itemId: ITEM_ID,
  threadId: THREAD_ID,
  momentId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2e",
  conceptLabel: "Riemann sums",
  text: "What does the area under the curve approximate?",
  dueAt: NOW,
};

const NOTEBOOK = {
  threadId: THREAD_ID,
  discovered: [{ text: "Fig. 3 · Area under the curve", figNumber: 3 }],
  explanations: [],
  nextCursor: null,
  pending: [],
  toReview: [REVIEW_LINE],
  summary: null,
};

describe("getNotebook", () => {
  it("gets the thread's notebook with credentials included and returns the validated shape", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, NOTEBOOK));
    const notebook = await getNotebook(THREAD_ID, {}, fetchImpl);
    expect(notebook.threadId).toBe(THREAD_ID);
    expect(sent).toEqual([
      {
        url: `/api/v1/threads/${THREAD_ID}/notebook`,
        method: "GET",
        body: undefined,
        credentials: "include",
      },
    ]);
  });

  it("adds the limit and an encoded cursor to the query string", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, NOTEBOOK));
    await getNotebook(THREAD_ID, { limit: 20, cursor: "a+b/c=" }, fetchImpl);
    expect(sent[0]?.url).toBe(`/api/v1/threads/${THREAD_ID}/notebook?limit=20&cursor=a%2Bb%2Fc%3D`);
  });

  it("encodes the thread id in the path", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, NOTEBOOK));
    await getNotebook("a/b", {}, fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/threads/a%2Fb/notebook");
  });

  it("rejects a notebook whose review line does not match the generated schema", async () => {
    const { fetchImpl } = fetchSpy(
      jsonResponse(200, { ...NOTEBOOK, toReview: [{ ...REVIEW_LINE, itemId: "not-a-uuid" }] }),
    );
    await expect(getNotebook(THREAD_ID, {}, fetchImpl)).rejects.toThrow();
  });

  it("maps a 404 to the ApiError the session client uses", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, {}));
    await expect(getNotebook(THREAD_ID, {}, fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });
});

describe("getReviewNotebook", () => {
  it("queries /notebook/review with the page options and returns review lines", async () => {
    const { fetchImpl, sent } = fetchSpy(
      jsonResponse(200, { items: [CROSS_LINE], nextCursor: "c2" }),
    );
    const page = await getReviewNotebook({ limit: 5, cursor: "c1" }, fetchImpl);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe("c2");
    expect(sent).toEqual([
      {
        url: "/api/v1/notebook/review?limit=5&cursor=c1",
        method: "GET",
        body: undefined,
        credentials: "include",
      },
    ]);
  });

  it("sends no query string when called without options and accepts a null next cursor on the last page", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { items: [], nextCursor: null }));
    const page = await getReviewNotebook({}, fetchImpl);
    expect(page).toEqual({ items: [], nextCursor: null });
    expect(sent[0]?.url).toBe("/api/v1/notebook/review");
  });

  it("rejects a page whose item fails the review line schema", async () => {
    const { fetchImpl } = fetchSpy(
      jsonResponse(200, { items: [{ itemId: ITEM_ID }], nextCursor: null }),
    );
    await expect(getReviewNotebook({}, fetchImpl)).rejects.toThrow();
  });
});
