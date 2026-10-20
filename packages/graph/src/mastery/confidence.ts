import { type Posterior, uncertainty } from "./beta.js";

// Standard deviation of the Beta(1,1) prior: the largest uncertainty a row can have.
const PRIOR_UNCERTAINTY = Math.sqrt(1 / 12);

// Confidence in the estimate, in [0,1]: 0 at the prior, approaching 1 as evidence accumulates.
export function confidenceOf(posterior: Posterior): number {
  return Math.min(1, Math.max(0, 1 - uncertainty(posterior) / PRIOR_UNCERTAINTY));
}
