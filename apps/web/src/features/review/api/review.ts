import type { z } from "zod";

// Generated review schemas (contracts/schemas/review-*.schema.yaml), exported by @aporia/core.
import {
  ReviewAnswerSchema,
  ReviewPageSchema,
  ReviewPromptSchema,
  ReviewReplySchema,
  ReviewSummarySchema,
} from "@aporia/core/generated";
import type { ReviewPage, ReviewPrompt, ReviewReply, ReviewSummary } from "@aporia/core/generated";
import { requestJson, sendRequest } from "../../session/api/http";
import type { ApiRequest, FetchLike } from "../../session/api/http";

/** Like requestJson, but a 204 means "nothing to return": resolves to null without reading a body. */
async function requestNullableJson<S extends z.ZodType>(
  request: ApiRequest,
  schema: S,
  fetchImpl?: FetchLike,
): Promise<z.output<S> | null> {
  const response = await sendRequest(request, fetchImpl);
  if (response.status === 204) {
    return null;
  }
  const data: unknown = await response.json();
  return schema.parse(data);
}

/** GET /review/next: the next prepared item that is due, or null when nothing is due (204). */
export function getNextReview(fetchImpl?: FetchLike): Promise<ReviewPrompt | null> {
  return requestNullableJson(
    { method: "GET", path: "/review/next", okStatuses: [200, 204] },
    ReviewPromptSchema,
    fetchImpl,
  );
}

/**
 * POST /review/{itemId}/answer: the person's own words for one prompt. The reply says what to look at next and never
 * a verdict. 404 means an unknown item; 409 means the item is not prepared yet. An empty answer throws before any request.
 */
export function answerReview(
  itemId: string,
  answer: string,
  fetchImpl?: FetchLike,
): Promise<ReviewReply> {
  return requestJson(
    {
      method: "POST",
      path: `/review/${encodeURIComponent(itemId)}/answer`,
      body: ReviewAnswerSchema.parse({ answer }),
      okStatuses: [200],
    },
    ReviewReplySchema,
    fetchImpl,
  );
}

/** GET /review/summary: how many prompts are due now, and when the next one comes back. Counts only. */
export function getReviewSummary(fetchImpl?: FetchLike): Promise<ReviewSummary> {
  return requestJson(
    { method: "GET", path: "/review/summary", okStatuses: [200] },
    ReviewSummarySchema,
    fetchImpl,
  );
}

export interface ReviewPageQuery {
  readonly limit?: number;
  readonly cursor?: string;
}

/** GET /notebook/review: due prompts across every thread, each naming its thread. Paged by an opaque cursor. */
export function getReviewPage(
  query: ReviewPageQuery = {},
  fetchImpl?: FetchLike,
): Promise<ReviewPage> {
  const params = new URLSearchParams();
  if (query.limit !== undefined) {
    params.set("limit", String(query.limit));
  }
  if (query.cursor !== undefined) {
    params.set("cursor", query.cursor);
  }
  const search = params.toString();
  const path = search === "" ? "/notebook/review" : `/notebook/review?${search}`;
  return requestJson({ method: "GET", path, okStatuses: [200] }, ReviewPageSchema, fetchImpl);
}
