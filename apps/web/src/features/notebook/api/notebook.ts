import type { z } from "zod";

// The notebook shapes come from contracts/schemas/notebook.schema.yaml, exported by @aporia/core.
import { NotebookSchema, ReviewPageSchema } from "@aporia/core/generated";
import type { Notebook, ReviewPage } from "@aporia/core/generated";
import { requestJson } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";

/** One review item of a thread: the generated `toReview` element, so the two cannot drift apart. */
export const ReviewLineSchema = NotebookSchema.shape.toReview.element;
export type ReviewLine = z.output<typeof ReviewLineSchema>;

/**
 * One page of review items across the learner's threads: the generated ReviewPage, whose items also carry the
 * thread id (the per-thread line does not). `nextCursor` is opaque and null on the last page.
 */
const ReviewNotebookPageSchema = ReviewPageSchema;
export type ReviewNotebookPage = ReviewPage;
export type CrossThreadReviewLine = ReviewPage["items"][number];

/** Paging for the notebook reads: a page size and the opaque cursor the previous page returned. */
export interface PageOptions {
  readonly limit?: number;
  readonly cursor?: string;
}

/** Appends `?limit=&cursor=` for the options that are set; with none set the path is returned unchanged. */
function withPageQuery(path: string, page: PageOptions): string {
  const search = new URLSearchParams();
  if (page.limit !== undefined) {
    search.set("limit", String(page.limit));
  }
  if (page.cursor !== undefined) {
    search.set("cursor", page.cursor);
  }
  const query = search.toString();
  return query === "" ? path : `${path}?${query}`;
}

/** GET /threads/{threadId}/notebook: the thread's flat reading. Only the explanations are paginated. */
export function getNotebook(
  threadId: string,
  page: PageOptions = {},
  fetchImpl?: FetchLike,
): Promise<Notebook> {
  return requestJson(
    {
      method: "GET",
      path: withPageQuery(`/threads/${encodeURIComponent(threadId)}/notebook`, page),
      okStatuses: [200],
    },
    NotebookSchema,
    fetchImpl,
  );
}

/** GET /notebook/review: the learner's review items across threads, one page at a time. */
export function getReviewNotebook(
  page: PageOptions = {},
  fetchImpl?: FetchLike,
): Promise<ReviewNotebookPage> {
  return requestJson(
    { method: "GET", path: withPageQuery("/notebook/review", page), okStatuses: [200] },
    ReviewNotebookPageSchema,
    fetchImpl,
  );
}
