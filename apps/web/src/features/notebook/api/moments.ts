// The thread's moment list comes from contracts (MomentList), exported by @aporia/core.
import { MomentListSchema, ThreadSchema } from "@aporia/core/generated";
import type { MomentList, Thread } from "@aporia/core/generated";
import { z } from "zod";

import { requestJson } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";

export type MomentRef = MomentList["items"][number];

/** GET /threads/{threadId}/moments: one keyset page of the thread's figures, newest first, plus the latest one. */
export function listThreadMoments(
  threadId: string,
  page: { readonly cursor?: string; readonly limit?: number } = {},
  fetchImpl?: FetchLike,
): Promise<MomentList> {
  const search = new URLSearchParams();
  if (page.limit !== undefined) {
    search.set("limit", String(page.limit));
  }
  if (page.cursor !== undefined) {
    search.set("cursor", page.cursor);
  }
  const query = search.toString();
  const path = `/threads/${encodeURIComponent(threadId)}/moments${query === "" ? "" : `?${query}`}`;
  return requestJson({ method: "GET", path, okStatuses: [200] }, MomentListSchema, fetchImpl);
}

const ThreadListSchema = z.array(ThreadSchema);

/** GET /threads/search?q=: the learner's threads whose title or goal matches. A blank query throws before any request. */
export function searchThreads(query: string, fetchImpl?: FetchLike): Promise<Thread[]> {
  const q = query.trim();
  if (q === "") {
    return Promise.reject(new Error("a thread search needs a query"));
  }
  const path = `/threads/search?${new URLSearchParams({ q, limit: "20" }).toString()}`;
  return requestJson({ method: "GET", path, okStatuses: [200] }, ThreadListSchema, fetchImpl);
}
