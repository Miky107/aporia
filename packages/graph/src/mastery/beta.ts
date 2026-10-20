import type { EvidenceInput, EvidenceOutcome } from "./types.js";

// R-10 section 3.1: Beta(1,1) prior, weighted ADR-008 evidence.
export const HELP_PENALTY = 0.2;
export const PRIOR = 1;

// Score s of each outcome; null leaves the posterior untouched.
const OUTCOME_SCORE: Readonly<Record<EvidenceOutcome, number | null>> = {
  consistent: 1,
  partial: 0.5,
  tension: 0,
  inconclusive: null,
};

export interface Posterior {
  readonly alpha: number;
  readonly beta: number;
}

export function evidenceWeight(input: EvidenceInput): number {
  return Math.max(0, input.weight * (1 - HELP_PENALTY * input.helpLevel) * input.confidence);
}

// O(1): alpha += w*s, beta += w*(1-s). Monotone: alpha and beta never decrease.
export function updatePosterior(posterior: Posterior, input: EvidenceInput): Posterior {
  const score = OUTCOME_SCORE[input.outcome];
  if (score === null) {
    return { alpha: posterior.alpha, beta: posterior.beta };
  }
  const weight = evidenceWeight(input);
  return { alpha: posterior.alpha + weight * score, beta: posterior.beta + weight * (1 - score) };
}

// Posterior mean, in [0,1].
export function estimate({ alpha, beta }: Posterior): number {
  return alpha / (alpha + beta);
}

// Beta standard deviation, identical to the generated column in graph.mastery.
export function uncertainty({ alpha, beta }: Posterior): number {
  const total = alpha + beta;
  return Math.sqrt((alpha * beta) / (total * total * (total + 1)));
}
