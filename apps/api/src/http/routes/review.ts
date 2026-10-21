import {
  ReviewPageSchema,
  ReviewPromptSchema,
  ReviewReplySchema,
  ReviewSummarySchema,
} from "@aporia/core/generated";
import type { AppServices } from "../../application/services.js";
import type { ReviewLine } from "../../application/notebook-service.js";
import type { ReviewPrompt, ReviewReply, ReviewSummary } from "../../application/review-service.js";
import { defineRoute, type RouteEntry } from "../route.js";
import {
  pageQuerySchema,
  reviewAnswerBodySchema,
  reviewItemParamsSchema,
} from "../schemas/requests.js";

type ReviewRouteServices = Pick<AppServices, "notebook" | "review" | "challenges" | "clock">;

function lineView(line: ReviewLine) {
  return {
    itemId: line.itemId,
    threadId: line.threadId,
    momentId: line.momentId,
    conceptLabel: line.conceptLabel,
    text: line.text,
    dueAt: line.dueAt.toISOString(),
  };
}

function promptView(prompt: ReviewPrompt) {
  return {
    itemId: prompt.itemId,
    momentId: prompt.momentId,
    conceptLabel: prompt.conceptLabel,
    text: prompt.text,
    dueAt: prompt.dueAt.toISOString(),
  };
}

function replyView(reply: ReviewReply) {
  return {
    itemId: reply.itemId,
    reply: reply.reply,
    mode: reply.mode,
    nextDueAt: reply.nextDueAt.toISOString(),
  };
}

function summaryView(summary: ReviewSummary, challengeDueCount: number) {
  return {
    dueCount: summary.dueCount,
    challengeDueCount,
    nextDueAt: summary.nextDueAt?.toISOString() ?? null,
  };
}

/** Retrieval routes (SPEC-08, SPEC-15 Phase II). Replies and summaries carry dates and counts, never a grade or verdict. */
export function reviewRoutes(services: ReviewRouteServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getNotebookReview",
      method: "get",
      path: "/notebook/review",
      query: pageQuerySchema,
      responses: { 200: ReviewPageSchema },
      handler: async ({ query, userId }) => {
        const page = await services.notebook.crossThreadReview(userId, query);
        return {
          status: 200,
          body: { items: page.items.map(lineView), nextCursor: page.nextCursor },
        };
      },
    }),
    defineRoute({
      operationId: "getReviewNext",
      method: "get",
      path: "/review/next",
      responses: { 200: ReviewPromptSchema, 204: null },
      handler: async ({ userId }) => {
        const prompt = await services.review.next(userId, services.clock.now());
        return prompt === null ? { status: 204 } : { status: 200, body: promptView(prompt) };
      },
    }),
    defineRoute({
      operationId: "answerReview",
      method: "post",
      path: "/review/{itemId}/answer",
      params: reviewItemParamsSchema,
      body: reviewAnswerBodySchema,
      responses: { 200: ReviewReplySchema },
      handler: async ({ params, body, userId }) => {
        const reply = await services.review.answer(
          userId,
          params.itemId,
          body.answer,
          services.clock.now(),
        );
        return { status: 200, body: replyView(reply) };
      },
    }),
    defineRoute({
      operationId: "getReviewSummary",
      method: "get",
      path: "/review/summary",
      responses: { 200: ReviewSummarySchema },
      handler: async ({ userId }) => {
        const now = services.clock.now();
        const summary = await services.review.summary(userId, now);
        const challengeDueCount = await services.challenges.dueCount(userId, now);
        return { status: 200, body: summaryView(summary, challengeDueCount) };
      },
    }),
  ];
}
