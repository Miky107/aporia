// Mirrors `limits` in contracts/schemas/expression.yaml.
export const MAX_DEPTH = 24;
/** Wall-clock budget for render-time evaluation; load-dependent by nature, so it is a safety net, not the primary bound. */
export const MAX_EVAL_MS = 2;
/** Deterministic budget on evaluation steps: the same expression always costs the same steps on every machine. */
export const MAX_STEPS = 1_000_000;
/** Hard cap on source length so the tokenizer and parser stay bounded. */
export const MAX_SOURCE_LENGTH = 2048;
/** Hard cap on iterations of numeric methods (riemann n, sum range). */
export const MAX_ITERATIONS = 100_000;
/** The deadline is only consulted every this many evaluation steps. */
export const DEADLINE_CHECK_INTERVAL = 256;
