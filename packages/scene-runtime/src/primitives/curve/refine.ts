/**
 * Adaptive sampling: a uniform grid misses what is narrower than its step (a resonance notch of Q ~ 1e5 reads -26 dB
 * instead of -36). Around every local extremum of the grid the true extremum is found by golden-section search and the
 * shape around it is drawn with geometrically closer samples; steep jumps are bisected. Bounded extra work per curve.
 */
import type { Fn, Sample } from "../../model/index.js";

/** Extrema refined per curve; a fast oscillation keeps its uniform grid beyond this. */
const MAX_EXTREMA = 48;
/** Golden-section steps: the bracket shrinks to 0.618^40 ~ 4e-9 of two grid steps. */
const SEARCH_STEPS = 40;
/** Samples on each side of a refined extremum, at h/2, h/4, ... h/2^SHAPE_LEVELS. */
const SHAPE_LEVELS = 12;
/** A step whose rise exceeds this share of the curve's span is bisected. */
const JUMP_SHARE = 0.08;
const JUMP_DEPTH = 5;
const MAX_JUMPS = 64;
const INV_PHI = (Math.sqrt(5) - 1) / 2;

const finite = (y: number): boolean => Number.isFinite(y);

/** O(steps) x of the minimum of `sign * fn` on [a, b], assuming one extremum there. */
function goldenSearch(fn: Fn, [a0, b0]: readonly [number, number], sign: number): number {
  let [a, b] = [a0, b0];
  const g = (x: number): number => {
    const y = sign * fn(x);
    return finite(y) ? y : Number.POSITIVE_INFINITY;
  };
  let c = b - INV_PHI * (b - a);
  let d = a + INV_PHI * (b - a);
  let [gc, gd] = [g(c), g(d)];
  for (let step = 0; step < SEARCH_STEPS; step += 1) {
    if (gc < gd) {
      [b, d, gd] = [d, c, gc];
      c = b - INV_PHI * (b - a);
      gc = g(c);
    } else {
      [a, c, gc] = [c, d, gd];
      d = a + INV_PHI * (b - a);
      gd = g(d);
    }
  }
  return (a + b) / 2;
}

/** O(1) +1 for a local minimum of the grid at i, -1 for a maximum, 0 otherwise. */
const yAt = (base: readonly Sample[], i: number): number => base[i]?.y ?? Number.NaN;

function extremumAt(base: readonly Sample[], i: number): number {
  const [l, m, r] = [yAt(base, i - 1), yAt(base, i), yAt(base, i + 1)];
  if (![l, m, r].every(finite) || (l === m && m === r)) return 0;
  if (m <= l && m <= r) return 1;
  return m >= l && m >= r ? -1 : 0;
}

/** A refined extremum deeper than the grid's by less than this share of the span is smooth: the grid draws it. */
const SHARP_SHARE = 0.002;

/**
 * O(levels) The extremum near grid point i and samples closing in on it from both sides; nothing when the grid already
 * draws it (a smooth peak), so ordinary curves keep their uniform samples.
 */
function aroundExtremum(
  fn: Fn,
  base: readonly Sample[],
  [i, sign]: readonly [number, number],
  span: number,
): Sample[] {
  const lo = base[i - 1]?.x ?? 0;
  const hi = base[i + 1]?.x ?? 0;
  const xm = goldenSearch(fn, [lo, hi], sign);
  const ym = fn(xm);
  const grid = base[i]?.y ?? ym;
  if (!finite(ym) || sign * (grid - ym) <= SHARP_SHARE * span) return [];
  const h = (hi - lo) / 2;
  const xs = [xm];
  for (let k = 1; k <= SHAPE_LEVELS; k += 1) xs.push(xm - h / 2 ** k, xm + h / 2 ** k);
  return xs.filter((x) => x > lo && x < hi).map((x) => ({ x, y: fn(x) }));
}

/** O(2^depth) Midpoints of a steep step, bisected while the rise stays steep. */
function bisect(fn: Fn, [a, b]: readonly [Sample, Sample], limit: number, depth: number): Sample[] {
  if (depth >= JUMP_DEPTH || !(Math.abs(b.y - a.y) > limit)) return [];
  const x = (a.x + b.x) / 2;
  const mid = { x, y: fn(x) };
  if (!finite(mid.y)) return [mid];
  return [
    ...bisect(fn, [a, mid], limit, depth + 1),
    mid,
    ...bisect(fn, [mid, b], limit, depth + 1),
  ];
}

/** O(n) Max - min of the finite samples (0 when fewer than two). */
function spanOf(base: readonly Sample[]): number {
  const ys = base.map((s) => s.y).filter(finite);
  return ys.length < 2 ? 0 : Math.max(...ys) - Math.min(...ys);
}

/** O(n) Grid indices that are local extrema (with their sign), the first MAX_EXTREMA. */
const extremaOf = (base: readonly Sample[]): [number, number][] =>
  base
    .map((_, i): [number, number] => [i, i > 0 && i < base.length - 1 ? extremumAt(base, i) : 0])
    .filter(([, sign]) => sign !== 0)
    .slice(0, MAX_EXTREMA);

/** O(n) Grid steps whose rise exceeds `limit`, the first MAX_JUMPS (by their right index). */
const jumpsOf = (base: readonly Sample[], limit: number): number[] =>
  base
    .map((b, i) => {
      const a = base[i - 1];
      return a && finite(a.y) && finite(b.y) && Math.abs(b.y - a.y) > limit ? i : -1;
    })
    .filter((i) => i > 0)
    .slice(0, MAX_JUMPS);

/** O(n + extrema * levels) `base` (a uniform grid of `fn`) with samples added at its extrema and steep steps. */
export function refineSamples(fn: Fn, base: readonly Sample[]): Sample[] {
  const span = spanOf(base);
  if (base.length < 3 || span === 0) return [...base];
  const limit = JUMP_SHARE * span;
  const extra = [
    ...extremaOf(base).flatMap((at) => aroundExtremum(fn, base, at, span)),
    ...jumpsOf(base, limit).flatMap((i) => {
      const [a, b] = [base[i - 1], base[i]];
      return a && b ? bisect(fn, [a, b], limit, 0) : [];
    }),
  ];
  return extra.length === 0 ? [...base] : [...base, ...extra].sort((p, q) => p.x - q.x);
}
