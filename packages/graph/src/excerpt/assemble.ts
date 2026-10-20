import { PlannerExcerptSchema, type PlannerExcerpt } from "@aporia/core/generated";
import type { PrereqState } from "../closure/types.js";
import type { Stuck } from "../closure/stuck.js";
import { PLANNER_BOUNDS } from "../kinds.js";
import type { DueRow, EvidenceRow, FrontierRow, MisconceptionRow, MomentRow } from "../ports/models.js";
import { chainIdsOf, dueItem, evidenceItems, frontierItem, misconceptionItem, momentItem } from "./fields.js";

const MAX_REPAIRS = 3;

// Everything the six indexed queries returned, plus the derived stuck verdict.
export interface ExcerptParts {
  readonly frontier: readonly FrontierRow[];
  readonly due: readonly DueRow[];
  readonly misconceptions: readonly MisconceptionRow[];
  readonly evidence: readonly EvidenceRow[];
  readonly chain: readonly PrereqState[];
  readonly moments: readonly MomentRow[];
  readonly stuck: Stuck | null;
}

// Pure and deterministic. Re-applies the generated bounds (a misbehaving adapter cannot overflow the excerpt)
// and validates against the generated schema, so the output is exactly the contract shape or it throws.
export function assembleExcerpt(parts: ExcerptParts): PlannerExcerpt {
  const excerpt: PlannerExcerpt = {
    frontier: parts.frontier.slice(0, PLANNER_BOUNDS.frontier).map(frontierItem),
    due: parts.due.slice(0, PLANNER_BOUNDS.due).map(dueItem),
    openMisconceptions: parts.misconceptions
      .slice(0, PLANNER_BOUNDS.openMisconceptions)
      .map((row) => misconceptionItem(row, MAX_REPAIRS)),
    recentEvidence: evidenceItems(parts.evidence.slice(0, PLANNER_BOUNDS.recentEvidence)),
    prereqChain: chainIdsOf(parts.chain.slice(0, PLANNER_BOUNDS.prereqChain)),
    recentMoments: parts.moments.slice(0, PLANNER_BOUNDS.recentMoments).map(momentItem),
    stuck: parts.stuck,
  };
  return PlannerExcerptSchema.parse(excerpt);
}
