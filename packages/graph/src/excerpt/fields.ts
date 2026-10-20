import { EVIDENCE_KINDS, type EvidenceKind, type PlannerExcerpt } from "@aporia/core/generated";
import type { PrereqState } from "../closure/types.js";
import { clampConfidence } from "../misconception/detect.js";
import type { DueRow, EvidenceRow, FrontierRow, MisconceptionRow, MomentRow } from "../ports/models.js";

type Frontier = PlannerExcerpt["frontier"][number];

export const TITLE_MAX = 80;
export const REASON_MAX = 120;

const unit = (value: number): number => Math.min(1, Math.max(0, value));
const title = (value: string): string => value.slice(0, TITLE_MAX);

// Short factual label for the planner; the stored reason jsonb is { state, mandatory, unlocks }.
export function reasonOf(row: FrontierRow): string {
  const unlocks = typeof row.reason["unlocks"] === "number" ? row.reason["unlocks"] : 0;
  const facts = [
    row.stretch ? "a prerequisite still being introduced" : "prerequisites practiced",
    row.reason["mandatory"] === true ? "required by the contract" : null,
    unlocks > 0 ? `unlocks ${String(unlocks)} concepts` : null,
  ];
  return facts.filter((fact): fact is string => fact !== null).join("; ").slice(0, REASON_MAX);
}

export function frontierItem(row: FrontierRow): Frontier {
  return {
    knId: row.knId,
    title: title(row.title),
    state: row.state,
    estimate: unit(row.estimate),
    score: row.score,
    stretch: row.stretch,
    reason: reasonOf(row),
  };
}

export const dueItem = (row: DueRow): PlannerExcerpt["due"][number] => ({
  knId: row.knId,
  title: title(row.title),
  dueSince: row.dueSince.toISOString(),
});

export const misconceptionItem = (row: MisconceptionRow, maxRepairs: number): PlannerExcerpt["openMisconceptions"][number] => ({
  misconceptionId: row.misconceptionId,
  conceptId: row.conceptId,
  confidence: clampConfidence(row.confidence),
  repairedBy: row.repairedBy.slice(0, maxRepairs),
});

// The contract lists five evidence kinds; internal "review" evidence is a recall of earlier material.
function contractKind(kind: string): EvidenceKind | null {
  const mapped = kind === "review" ? "recall" : kind;
  return EVIDENCE_KINDS.find((candidate) => candidate === mapped) ?? null;
}

export function evidenceItems(rows: readonly EvidenceRow[]): PlannerExcerpt["recentEvidence"] {
  return rows.flatMap((row) => {
    const kind = contractKind(row.kind);
    return kind === null ? [] : [{ knId: row.knId, kind, outcome: row.outcome, at: row.at.toISOString() }];
  });
}

export const momentItem = (row: MomentRow): PlannerExcerpt["recentMoments"][number] => ({
  momentId: row.momentId,
  figNumber: Math.max(1, Math.trunc(row.figNumber)),
  title: title(row.title),
});

export const chainIdsOf = (rows: readonly PrereqState[]): string[] => rows.map((row) => row.knId);
