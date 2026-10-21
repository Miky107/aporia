import { evaluate, type Node } from "../expression/index.js";

/** Points across the domain: enough for a faithful axes range, cheap enough for the fast path. */
export const SAMPLES = 65;
/** Padding above and below the sampled range, as a share of its width. */
const PAD = 0.1;
/** Relative tolerance of the checks, scaled to the size of the values they compare. */
const TOL = 1e-9;

/** The values a template derives from its expression and domain (the catalog's `derivedHoles`). */
export interface Derived {
  readonly mid: number;
  readonly midY: number;
  readonly yRange: readonly [number, number];
  readonly tol: number;
}

export type Derivation =
  { readonly ok: true; readonly value: Derived } | { readonly ok: false; readonly error: string };

type Value =
  { readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: string };
type Sampled =
  | { readonly ok: true; readonly ys: readonly number[] }
  | { readonly ok: false; readonly error: string };

function valueAt(ast: Node, x: number): Value {
  const result = evaluate(ast, { vars: { x } });
  if (!result.ok)
    return {
      ok: false,
      error: `the expression fails at x = ${String(x)}: ${result.error.message}`,
    };
  if (!Number.isFinite(result.value))
    return { ok: false, error: `the expression is not finite at x = ${String(x)}` };
  return { ok: true, value: result.value };
}

function samplesOf(ast: Node, a: number, b: number): Sampled {
  const ys: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const at = valueAt(ast, a + ((b - a) * i) / (SAMPLES - 1));
    if (!at.ok) return at;
    ys.push(at.value);
  }
  return { ok: true, ys };
}

/** Includes zero, the baseline of area and bar figures, so a rectangle never leaves the axes. */
function rangeOf(ys: readonly number[]): readonly [number, number] {
  const lo = Math.min(0, ...ys);
  const hi = Math.max(0, ...ys);
  const pad = hi > lo ? (hi - lo) * PAD : 1;
  return [lo - pad, hi + pad];
}

function tolOf(a: number, b: number, ys: readonly number[]): number {
  const magnitude = Math.max(1, ...ys.map((y) => Math.abs(y)));
  return TOL * magnitude * Math.max(1, b - a);
}

/** Samples the expression across [a, b] and reads the midpoint. Fails if the expression is not finite anywhere on the domain. */
export function deriveHoles(ast: Node, a: number, b: number): Derivation {
  if (!(a < b)) return { ok: false, error: 'hole "b" must be greater than hole "a"' };
  const sampled = samplesOf(ast, a, b);
  if (!sampled.ok) return sampled;
  const mid = (a + b) / 2;
  const midY = valueAt(ast, mid);
  if (!midY.ok) return midY;
  return {
    ok: true,
    value: { mid, midY: midY.value, yRange: rangeOf(sampled.ys), tol: tolOf(a, b, sampled.ys) },
  };
}
