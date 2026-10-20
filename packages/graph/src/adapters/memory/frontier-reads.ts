import { estimate } from "../../mastery/beta.js";
import type { KnId } from "../../mastery/types.js";
import type { DueRow, FrontierRow } from "../../ports/models.js";
import type { GraphReader } from "../../ports/reader.js";
import type { MemoryGraphState, StoredMastery } from "./types.js";

const byIdAsc = <T extends { readonly knId: string }>(a: T, b: T): number => (a.knId < b.knId ? -1 : a.knId > b.knId ? 1 : 0);

export function createFrontierReads(
  state: MemoryGraphState,
  title: (knId: KnId) => string,
  masteryOf: (learnerId: string, knId: KnId) => StoredMastery | undefined,
): Pick<GraphReader, "frontier" | "due"> {
  return {
    frontier: (learnerId, contractId, k) =>
      Promise.resolve(
        [...state.frontier.values()]
          .filter((row) => row.learnerId === learnerId && row.contractId === contractId)
          .sort((a, b) => b.score - a.score || byIdAsc(a, b))
          .slice(0, k)
          .map((row): FrontierRow => {
            const mastery = masteryOf(learnerId, row.knId);
            return {
              knId: row.knId,
              title: title(row.knId),
              state: mastery?.state ?? "not_introduced",
              estimate: mastery === undefined ? 0.5 : estimate(mastery),
              score: row.score,
              stretch: row.stretch,
              reason: row.reason,
              lastTouchedAt: mastery?.updatedAt ?? null,
              intervalDays: mastery?.intervalDays ?? null,
            };
          }),
      ),
    due: (learnerId, now, k) =>
      Promise.resolve(
        [...state.mastery.entries()]
          .filter(([key, row]) => key.startsWith(`${learnerId}|`) && row.nextReviewAt !== null && row.nextReviewAt <= now)
          .sort(([, a], [, b]) => (a.nextReviewAt?.getTime() ?? 0) - (b.nextReviewAt?.getTime() ?? 0) || byIdAsc(a, b))
          .slice(0, k)
          .map(([, row]): DueRow => ({ knId: row.knId, title: title(row.knId), dueSince: row.nextReviewAt ?? now })),
      ),
  };
}
