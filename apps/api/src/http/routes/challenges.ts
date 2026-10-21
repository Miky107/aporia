import { ChallengeOutcomeSchema, ReviewUpNextSchema } from "@aporia/core/generated";
import type { ChallengeAttemptReply } from "../../application/challenges/attempt.js";
import type { ChallengePrompt } from "../../application/challenges/service.js";
import type { ReviewPrompt } from "../../application/review-service.js";
import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { challengeAttemptBodySchema, challengeParamsSchema } from "../schemas/requests.js";

type ChallengeRouteServices = Pick<AppServices, "review" | "challenges" | "clock">;

function recallView(prompt: ReviewPrompt) {
  return {
    itemId: prompt.itemId,
    momentId: prompt.momentId,
    conceptLabel: prompt.conceptLabel,
    text: prompt.text,
    dueAt: prompt.dueAt.toISOString(),
  };
}

function challengeView(prompt: ChallengePrompt) {
  return {
    challengeId: prompt.challengeId,
    threadId: prompt.threadId,
    conceptLabel: prompt.conceptLabel,
    kind: prompt.kind,
    frame: prompt.frame,
    support: prompt.support,
    problem: prompt.problem,
    dueAt: prompt.dueAt.toISOString(),
  };
}

function outcomeView(outcome: ChallengeAttemptReply) {
  return {
    challengeId: outcome.challengeId,
    reply: outcome.reply,
    mode: outcome.mode,
    nextDueAt: outcome.nextDueAt.toISOString(),
    guided: outcome.guided,
  };
}

async function upNext(services: ChallengeRouteServices, userId: string) {
  const now = services.clock.now();
  const recall = await services.review.next(userId, now);
  const kind = await services.challenges.upNextKind(userId, now, recall !== null);
  if (kind === "recall" && recall !== null)
    return { kind, recall: recallView(recall), challenge: null };
  const challenge = kind === "challenge" ? await services.challenges.next(userId, now) : null;
  if (challenge === null) return null;
  return { kind: "challenge" as const, recall: null, challenge: challengeView(challenge) };
}

/** Interleaved recall and challenges (SPEC-08 §4). Replies carry what to look at next and a date, never a verdict. */
export function challengeRoutes(services: ChallengeRouteServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getReviewUpNext",
      method: "get",
      path: "/review/up-next",
      responses: { 200: ReviewUpNextSchema, 204: null },
      handler: async ({ userId }) => {
        const body = await upNext(services, userId);
        return body === null ? { status: 204 } : { status: 200, body };
      },
    }),
    defineRoute({
      operationId: "attemptChallenge",
      method: "post",
      path: "/challenges/{challengeId}/attempt",
      params: challengeParamsSchema,
      body: challengeAttemptBodySchema,
      responses: { 200: ChallengeOutcomeSchema },
      handler: async ({ params, body, userId }) => {
        const outcome = await services.challenges.attempt(
          userId,
          params.challengeId,
          body.answer,
          services.clock.now(),
        );
        return { status: 200, body: outcomeView(outcome) };
      },
    }),
  ];
}
