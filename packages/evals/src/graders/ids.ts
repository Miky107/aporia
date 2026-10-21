/** Graders with a real implementation behind them. */
export const IMPLEMENTED_GRADER_IDS = [
  "schema",
  "expect",
  "field-match",
  "range",
  "contains",
  "json-path-equals",
  "absent",
  "scene-valid",
  "scene-checks",
  "scene-display",
  "verdict-lexicon",
  "one-question",
  "grounded-question",
  "socratic-form",
  "leakage-lex",
  "leak",
  "lang",
  "max-length",
  "payload-absent",
  "grounding-coverage",
  "nontoy",
  "probe-truth",
  "latency-budget",
  "cost-budget",
  "event-emitted",
  "event-absent",
  "policy",
  "judge",
  "span-literal",
  "challenge-draft",
  "challenge-move",
  "challenge-result",
  "challenge-step",
  "challenge-echo",
  "slow-code-safe",
] as const;

/**
 * Graders accepted in case YAML (R-09, R-08 8.3-8.4) whose implementation is still to come.
 * `expr` needs an expression language; `leakage-sem` needs a labelled calibration set (ADR-021 section 3).
 */
export const DEFERRED_GRADER_IDS = ["expr", "leakage-sem"] as const;

/** Graders that need the whole run (a set of outputs), so they act as suite metrics and never appear in a case. */
export const SUITE_GRADER_IDS = ["primitive-diversity", "interaction-diversity"] as const;

export const GRADER_IDS = [...IMPLEMENTED_GRADER_IDS, ...DEFERRED_GRADER_IDS] as const;

export type ImplementedGraderId = (typeof IMPLEMENTED_GRADER_IDS)[number];
export type DeferredGraderId = (typeof DEFERRED_GRADER_IDS)[number];
export type SuiteGraderId = (typeof SUITE_GRADER_IDS)[number];
export type GraderId = ImplementedGraderId | DeferredGraderId;

/** Deferred graders: a case may list them; the L1 runner notes them instead of failing. */
export const DEFERRED_GRADERS: ReadonlySet<string> = new Set(DEFERRED_GRADER_IDS);

export function isGraderId(value: string): value is GraderId {
  return (GRADER_IDS as readonly string[]).includes(value);
}

export function isDeferredGrader(id: GraderId): id is DeferredGraderId {
  return DEFERRED_GRADERS.has(id);
}
