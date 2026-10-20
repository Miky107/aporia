import type { PlannerExcerpt, Progression } from "@aporia/core/generated";
import type { KnId } from "../mastery/types.js";
import type { RankedCandidate } from "../progression/rank.js";
import type { ExcerptInput } from "./models.js";

// What the tutor calls. Everything else in the package is plumbing behind it.
export interface ProgressionQuery {
  // The bounded planner excerpt (<= ~29 rows, <= 6 indexed queries, always schema-valid).
  excerpt(input: ExcerptInput): Promise<PlannerExcerpt>;
  // Mastery of the given concepts in the Progression contract shape.
  progressions(learnerId: string, knIds: readonly KnId[]): Promise<readonly Progression[]>;
  // Frontier window re-ranked by readiness, novelty and spacing; best first, at most k.
  rankedFrontier(learnerId: string, contractId: string, now: Date, k: number): Promise<readonly RankedCandidate[]>;
}
