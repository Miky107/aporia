import type { PlannerExcerpt, Progression } from "@aporia/core/generated";
import { minimalFailedPrereq } from "../closure/stuck.js";
import { EXCERPT_CLOSURE_DEPTH } from "../closure/types.js";
import { PLANNER_BOUNDS } from "../kinds.js";
import { toProgression } from "../progression/derive.js";
import { rankCandidates } from "../progression/rank.js";
import type { ExcerptInput, FrontierRow } from "../ports/models.js";
import type { ProgressionQuery } from "../ports/progression-query.js";
import { type GraphReader, MAX_BATCH } from "../ports/reader.js";
import { assembleExcerpt } from "./assemble.js";

// Window the ranking looks at: a bounded multiple of the excerpt bound, still one indexed range scan.
export const RANK_WINDOW = 20;

async function frontierOf(reader: GraphReader, input: ExcerptInput): Promise<readonly FrontierRow[]> {
  return input.contractId === null ? [] : reader.frontier(input.learnerId, input.contractId, PLANNER_BOUNDS.frontier);
}

// The chain belongs to the concept the learner is on: the stuck one, else the best frontier candidate.
async function chainFor(reader: GraphReader, input: ExcerptInput, frontier: readonly FrontierRow[]) {
  const target = input.stuckOn ?? frontier[0]?.knId;
  return target === undefined ? [] : reader.prereqChain(input.learnerId, target, EXCERPT_CLOSURE_DEPTH, PLANNER_BOUNDS.prereqChain);
}

// Six indexed queries: frontier, due, misconceptions, evidence, moments in one parallel round, then the chain.
async function excerpt(reader: GraphReader, input: ExcerptInput): Promise<PlannerExcerpt> {
  const [frontier, due, misconceptions, evidence, moments] = await Promise.all([
    frontierOf(reader, input),
    reader.due(input.learnerId, input.now, PLANNER_BOUNDS.due),
    reader.openMisconceptions(input.learnerId, PLANNER_BOUNDS.openMisconceptions),
    reader.recentEvidence(input.learnerId, input.threadId, PLANNER_BOUNDS.recentEvidence),
    reader.recentMoments(input.threadId, PLANNER_BOUNDS.recentMoments),
  ]);
  const chain = await chainFor(reader, input, frontier);
  const stuck = input.stuckOn === undefined ? null : { knId: input.stuckOn, minimalFailedPrereq: minimalFailedPrereq(chain, input.now) };
  return assembleExcerpt({ frontier, due, misconceptions, evidence, chain, moments, stuck });
}

async function progressions(reader: GraphReader, learnerId: string, knIds: readonly string[]): Promise<readonly Progression[]> {
  return (await reader.mastery(learnerId, knIds.slice(0, MAX_BATCH))).map(toProgression);
}

export function createProgressionQuery(reader: GraphReader): ProgressionQuery {
  return {
    excerpt: (input) => excerpt(reader, input),
    progressions: (learnerId, knIds) => progressions(reader, learnerId, knIds),
    rankedFrontier: async (learnerId, contractId, now, k) =>
      rankCandidates(await reader.frontier(learnerId, contractId, RANK_WINDOW), now, k),
  };
}
