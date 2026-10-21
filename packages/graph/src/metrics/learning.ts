import { estimate, updatePosterior, PRIOR, type Posterior } from "../mastery/beta.js";
import type { EvidenceOutcome, KnId } from "../mastery/types.js";

// Outcome metrics of contracts/metrics.yaml (retention_7d, retention_30d, transfer_ratio), read from
// learner.assessment_evidence. Pure: the db reads the rows, this file only counts.

/** One assessment_evidence row, reduced to one concept: what the outcome metrics read. */
export interface MetricEvidence {
  readonly knId: KnId;
  readonly kind: string;
  readonly outcome: EvidenceOutcome;
  readonly weight: number;
  readonly confidence: number;
  readonly helpLevel: number;
  readonly at: Date;
}

/** A share of concepts plus its denominator; null when no concept qualifies yet. */
export interface ConceptShare {
  readonly value: number | null;
  readonly concepts: number;
}

export interface LearningMetrics {
  readonly retention7d: ConceptShare;
  readonly retention30d: ConceptShare;
  readonly transferRatio: ConceptShare;
}

/** p_mastery a concept must reach, and keep at the later review, to count as retained. */
export const RETENTION_MASTERY = 0.8;
const DAY_MS = 86_400_000;
const SCORE: Readonly<Record<EvidenceOutcome, number | null>> = {
  consistent: 1,
  partial: 0.5,
  tension: 0,
  inconclusive: null,
};

function byConcept(rows: readonly MetricEvidence[]): Map<KnId, MetricEvidence[]> {
  const grouped = new Map<KnId, MetricEvidence[]>();
  for (const row of rows) grouped.set(row.knId, [...(grouped.get(row.knId) ?? []), row]);
  for (const list of grouped.values()) list.sort((a, b) => a.at.getTime() - b.at.getTime());
  return grouped;
}

/**
 * Whether one concept was retained `days` later: null when it never reached RETENTION_MASTERY or has no unaided
 * (help_level 0) evidence at least `days` after that point. The point it first reached the threshold stands for
 * "thread close", since a thread has no close event; the posterior is replayed from the rows, as the projection does.
 */
export function retainedAfter(rows: readonly MetricEvidence[], days: number): boolean | null {
  let posterior: Posterior = { alpha: PRIOR, beta: PRIOR };
  let reachedAt: number | null = null;
  for (const row of rows) {
    const next = updatePosterior(posterior, row);
    const at = row.at.getTime();
    if (
      reachedAt !== null &&
      row.helpLevel === 0 &&
      at - reachedAt >= days * DAY_MS &&
      SCORE[row.outcome] !== null
    ) {
      return estimate(next) >= RETENTION_MASTERY;
    }
    posterior = next;
    if (reachedAt === null && estimate(posterior) >= RETENTION_MASTERY) reachedAt = at;
  }
  return null;
}

function share(results: readonly (boolean | null)[]): ConceptShare {
  const counted = results.filter((result): result is boolean => result !== null);
  if (counted.length === 0) return { value: null, concepts: 0 };
  return { value: counted.filter(Boolean).length / counted.length, concepts: counted.length };
}

/** Mean outcome score of one kind of item; null when the concept has none that scored. */
function performance(rows: readonly MetricEvidence[], kind: string): number | null {
  const scores = rows.flatMap((row) => {
    const score = SCORE[row.outcome];
    return row.kind === kind && score !== null ? [score] : [];
  });
  return scores.length === 0 ? null : scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

/**
 * transfer_ratio: performance on transfer items over performance on mastery (solve) items, over the concepts that have
 * both. Summed before dividing, so one concept with no solved item cannot divide by zero.
 */
export function transferRatio(grouped: ReadonlyMap<KnId, readonly MetricEvidence[]>): ConceptShare {
  let transfer = 0;
  let mastery = 0;
  let concepts = 0;
  for (const rows of grouped.values()) {
    const onTransfer = performance(rows, "transfer");
    const onMastery = performance(rows, "solve");
    if (onTransfer === null || onMastery === null) continue;
    transfer += onTransfer;
    mastery += onMastery;
    concepts += 1;
  }
  return { value: concepts === 0 || mastery === 0 ? null : transfer / mastery, concepts };
}

export function learningMetrics(rows: readonly MetricEvidence[]): LearningMetrics {
  const grouped = byConcept(rows);
  const concepts = [...grouped.values()];
  return {
    retention7d: share(concepts.map((list) => retainedAfter(list, 7))),
    retention30d: share(concepts.map((list) => retainedAfter(list, 30))),
    transferRatio: transferRatio(grouped),
  };
}
