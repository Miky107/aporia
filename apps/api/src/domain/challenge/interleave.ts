import type { ReviewItem } from "../review/review-item.js";
import type { ChallengeTrack } from "./challenge-track.js";

const DAY_MS = 86_400_000;
/** Successful recalls a pinned figure needs before its concept is asked as a new problem. */
export const RECALL_SOLID_REPS = 2;

/** The review item that recalls the same worked moment or concept as the track, if any. */
export function recallFor(
  track: Pick<ChallengeTrack, "momentId" | "conceptLabel">,
  items: readonly ReviewItem[],
): ReviewItem | null {
  return (
    items.find((item) => track.momentId !== null && item.momentId === track.momentId) ??
    items.find((item) => item.conceptLabel === track.conceptLabel) ??
    null
  );
}

/**
 * Recall first, transfer after. While the figure of a concept is still being recalled (fewer than two repetitions
 * beyond its lapses), its challenge waits until one day after the next recall is due. A concept without a pinned figure is
 * not gated: there is no recall to wait for.
 */
export function gatedDueAt(track: ChallengeTrack, recall: ReviewItem | null): Date {
  if (recall === null || track.history.length > 0) return track.dueAt;
  if (recall.card.reps - recall.card.lapses >= RECALL_SOLID_REPS) return track.dueAt;
  const afterRecall = new Date(recall.dueAt.getTime() + DAY_MS);
  return afterRecall.getTime() > track.dueAt.getTime() ? afterRecall : track.dueAt;
}

export type UpNextKind = "recall" | "challenge";

export interface UpNextInput {
  readonly recallDue: boolean;
  readonly challengeDue: boolean;
  readonly lastRecallAt: Date | null;
  readonly lastChallengeAt: Date | null;
}

/**
 * Interleaving: when both are due, the kind answered less recently goes next, so recall and challenges alternate
 * instead of one queue draining before the other. Ties and first sessions start with recall.
 */
export function upNextKind(input: UpNextInput): UpNextKind | null {
  if (!input.recallDue) return input.challengeDue ? "challenge" : null;
  if (!input.challengeDue) return "recall";
  if (input.lastRecallAt === null) return "recall";
  if (input.lastChallengeAt === null) return "challenge";
  return input.lastChallengeAt.getTime() < input.lastRecallAt.getTime() ? "challenge" : "recall";
}
