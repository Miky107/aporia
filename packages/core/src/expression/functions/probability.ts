import { ExprError } from "../errors.js";
import { MAX_ITERATIONS } from "../limits.js";
import { dimensionless, densityRule } from "./dim-rules.js";
import { scalar, type FunctionTable } from "./types.js";

const domain = (message: string): ExprError => new ExprError("domain", message);

export function normalPdf(x: number, mu: number, sigma: number): number {
  if (!(sigma > 0)) throw domain("normal_pdf needs sigma > 0");
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

/** ln C(n, k) as a sum of logs over the smaller side; bounded by MAX_ITERATIONS. */
function lnChoose(n: number, k: number): number {
  const m = Math.min(k, n - k);
  let acc = 0;
  for (let i = 1; i <= m; i += 1) acc += Math.log((n - m + i) / i);
  return acc;
}

function checkBinomialArgs(k: number, n: number, p: number): void {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n < 0 || n > MAX_ITERATIONS) {
    throw domain("binomial_pmf needs integer k and 0 <= n <= " + String(MAX_ITERATIONS));
  }
  if (!(p >= 0 && p <= 1)) throw domain("binomial_pmf needs 0 <= p <= 1");
}

/** Closed forms for k outside the support and for p in {0, 1}. */
function degenerateBinomial(k: number, n: number, p: number): number | undefined {
  if (k < 0 || k > n) return 0;
  if (p === 0) return Number(k === 0);
  if (p === 1) return Number(k === n);
  return undefined;
}

export function binomialPmf(k: number, n: number, p: number): number {
  checkBinomialArgs(k, n, p);
  return degenerateBinomial(k, n, p) ?? Math.exp(lnChoose(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p));
}

export const PROBABILITY: FunctionTable = {
  normal_pdf: scalar(3, normalPdf, densityRule),
  binomial_pmf: scalar(3, binomialPmf, dimensionless),
};
