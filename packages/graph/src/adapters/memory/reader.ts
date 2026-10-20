import type { PrereqState } from "../../closure/types.js";
import { estimate } from "../../mastery/beta.js";
import type { KnId } from "../../mastery/types.js";
import type { EvidenceRow, MisconceptionRow, MomentRow } from "../../ports/models.js";
import { type GraphReader, MAX_BATCH } from "../../ports/reader.js";
import { createFrontierReads } from "./frontier-reads.js";
import { keyOf, type MemoryCurriculum, type MemoryGraphState, type StoredMastery } from "./types.js";

export function createMemoryReader(state: MemoryGraphState, curriculum: MemoryCurriculum): GraphReader {
  const title = (knId: KnId): string => curriculum.titles.get(knId) ?? knId;
  const masteryOf = (learnerId: string, knId: KnId): StoredMastery | undefined => state.mastery.get(keyOf(learnerId, knId));

  return {
    ...createFrontierReads(state, title, masteryOf),
    openMisconceptions: (learnerId, k) =>
      Promise.resolve(
        [...state.edges.values()]
          .filter((edge) => edge.learnerId === learnerId && edge.edgeKind === "holds" && edge.tInvalid === null)
          .sort((a, b) => b.seq - a.seq)
          .flatMap((edge): MisconceptionRow[] => {
            const known = curriculum.misconceptions.find((m) => m.misconceptionId === edge.toKnId);
            return known === undefined ? [] : [{ ...known, confidence: edge.confidence ?? 0 }];
          })
          .slice(0, k),
      ),
    recentEvidence: (learnerId, threadId, k) =>
      Promise.resolve(
        [...state.evidence.values()]
          .filter((row) => row.learnerId === learnerId && row.threadId === threadId && row.knIds[0] !== undefined)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.eventId < b.eventId ? 1 : -1))
          .slice(0, k)
          .map((row): EvidenceRow => ({ knId: row.knIds[0] ?? "", kind: row.kind, outcome: row.outcome, at: row.createdAt })),
      ),
    prereqChain: (learnerId, knId, maxDepth, k) =>
      Promise.resolve(
        curriculum.closure
          .filter((row) => row.descendant === knId && row.depth <= maxDepth)
          .sort((a, b) => a.depth - b.depth || (a.ancestor < b.ancestor ? -1 : 1))
          .slice(0, k)
          .map((row): PrereqState => {
            const mastery = masteryOf(learnerId, row.ancestor);
            return {
              knId: row.ancestor,
              depth: row.depth,
              estimate: mastery === undefined ? 0.5 : estimate(mastery),
              recentTension: mastery?.counts["recentTension"] ?? 0,
              touchedAt: mastery?.updatedAt ?? null,
            };
          }),
      ),
    recentMoments: (threadId, k) =>
      Promise.resolve(
        state.moments
          .filter((moment) => moment.threadId === threadId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, k)
          .map((moment): MomentRow => ({ momentId: moment.momentId, figNumber: moment.figNumber, title: moment.title })),
      ),
    mastery: (learnerId, knIds) =>
      Promise.resolve(
        knIds.slice(0, MAX_BATCH).flatMap((knId) => {
          const row = masteryOf(learnerId, knId);
          return row === undefined ? [] : [row];
        }),
      ),
  };
}
