import { type GraphReader, MAX_BATCH } from "@aporia/graph";
import type { AporiaTx } from "../repositories/_shared/scope";
import {
  masteryRows,
  prereqChainRows,
  recentEvidenceRows,
  recentMomentRows,
} from "./evidence-queries";
import { dueRows, frontierRows } from "./frontier-queries";
import { openMisconceptionRows } from "./holds";

// GraphReader over the caller's transaction (run it inside withLearnerScope so RLS sees the learner).
// Every method is one indexed, limit-bounded statement.
export function createDrizzleGraphReader(tx: AporiaTx): GraphReader {
  return {
    frontier: (learnerId, contractId, k) => frontierRows(tx, learnerId, contractId, k),
    due: (learnerId, now, k) => dueRows(tx, learnerId, now, k),
    openMisconceptions: (learnerId, k) => openMisconceptionRows(tx, learnerId, k),
    recentEvidence: (learnerId, threadId, k) => recentEvidenceRows(tx, learnerId, threadId, k),
    prereqChain: (learnerId, knId, maxDepth, k) =>
      prereqChainRows(tx, { learnerId, knId, maxDepth, k }),
    recentMoments: (threadId, k) => recentMomentRows(tx, threadId, k),
    mastery: (learnerId, knIds) => masteryRows(tx, learnerId, knIds.slice(0, MAX_BATCH)),
  };
}
