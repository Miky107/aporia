/** Plane geometry for assemblies: affine matrices, Catmull-Rom outlines, arc-length sampling and sagging bands. */

export interface Pt {
  readonly x: number;
  readonly y: number;
}

/** Affine map `(x, y) -> (a x + c y + e, b x + d y + f)`, the SVG/CSS `matrix()` order. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** O(1) `m` after `n`: apply `n` first, then `m`. */
export function compose(m: Matrix, n: Matrix): Matrix {
  const [a, b, c, d, e, f] = m;
  const [a2, b2, c2, d2, e2, f2] = n;
  return [
    a * a2 + c * b2,
    b * a2 + d * b2,
    a * c2 + c * d2,
    b * c2 + d * d2,
    a * e2 + c * f2 + e,
    b * e2 + d * f2 + f,
  ];
}

export const translate = (dx: number, dy: number): Matrix => [1, 0, 0, 1, dx, dy];

/** O(1) Rotation by `deg` degrees (clockwise on screen, y down) about `p`. */
export function rotateAbout(p: Pt, deg: number): Matrix {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return compose(translate(p.x, p.y), compose([cos, sin, -sin, cos, 0, 0], translate(-p.x, -p.y)));
}

/** O(1) Uniform scale by `k` about `p`. */
export const scaleAbout = (p: Pt, k: number): Matrix =>
  compose(translate(p.x, p.y), compose([k, 0, 0, k, 0, 0], translate(-p.x, -p.y)));

export const apply = (m: Matrix, p: Pt): Pt => ({
  x: m[0] * p.x + m[2] * p.y + m[4],
  y: m[1] * p.x + m[3] * p.y + m[5],
});

export const isIdentity = (m: Matrix): boolean =>
  m.every((v, i) => Math.abs(v - (IDENTITY[i] ?? 0)) < 1e-9);

/** Decimals kept for the linear part (a, b, c, d) and the translation (e, f) of a matrix written out. */
const LINEAR_DECIMALS = 6;
const SHIFT_DECIMALS = 2;

const rounded = (n: number, decimals: number): string => {
  const k = 10 ** decimals;
  return String(Math.round(n * k) / k);
};

/** A coordinate in path data, to the hundredth. */
const r2 = (n: number): string => rounded(n, SHIFT_DECIMALS);

/**
 * O(1) The CSS `transform` value of `m` (unitless translation is user units on SVG elements). The linear part keeps six
 * decimals: at 0.01 a rotation tilts by tenths of a degree and its pivot drifts by up to a pixel per hundred units.
 */
export const cssMatrix = (m: Matrix): string =>
  `matrix(${m.map((v, i) => rounded(v, i < 4 ? LINEAR_DECIMALS : SHIFT_DECIMALS)).join(",")})`;

const at = (pts: readonly Pt[], i: number, closed: boolean): Pt => {
  const n = pts.length;
  const k = closed ? ((i % n) + n) % n : Math.min(Math.max(i, 0), n - 1);
  return pts[k] ?? { x: 0, y: 0 };
};

/** The cubic Bézier controls of the Catmull-Rom span p1 -> p2: p1 + (p2 - p0) / 6 and p2 - (p3 - p1) / 6. */
function span(pts: readonly Pt[], i: number, closed: boolean): readonly [Pt, Pt, Pt, Pt] {
  const p0 = at(pts, i - 1, closed);
  const p1 = at(pts, i, closed);
  const p2 = at(pts, i + 1, closed);
  const p3 = at(pts, i + 2, closed);
  return [
    p1,
    { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
    { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    p2,
  ];
}

const spans = (n: number, closed: boolean): number => (closed ? n : n - 1);

/** O(n) A smooth path through every point, closed into a loop or left open. */
export function smoothPath(pts: readonly Pt[], closed: boolean): string {
  const first = pts[0];
  if (first === undefined) return "";
  if (pts.length === 2)
    return `M${r2(first.x)},${r2(first.y)}L${r2(at(pts, 1, false).x)},${r2(at(pts, 1, false).y)}`;
  const parts = [`M${r2(first.x)},${r2(first.y)}`];
  for (let i = 0; i < spans(pts.length, closed); i++) {
    const [, c1, c2, p2] = span(pts, i, closed);
    parts.push(`C${r2(c1.x)},${r2(c1.y)} ${r2(c2.x)},${r2(c2.y)} ${r2(p2.x)},${r2(p2.y)}`);
  }
  return closed ? `${parts.join("")}Z` : parts.join("");
}

const cubic = (s: readonly [Pt, Pt, Pt, Pt], t: number): Pt => {
  const u = 1 - t;
  const [a, b, c, d] = s;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
  return {
    x: w[0] * a.x + w[1] * b.x + w[2] * c.x + w[3] * d.x,
    y: w[0] * a.y + w[1] * b.y + w[2] * c.y + w[3] * d.y,
  };
};

/** O(n * per) The smooth path as a polyline, `per` samples per span. */
export function sampleSmooth(pts: readonly Pt[], closed: boolean, per = 12): Pt[] {
  if (pts.length < 3) return [...pts];
  const out: Pt[] = [at(pts, 0, closed)];
  for (let i = 0; i < spans(pts.length, closed); i++) {
    const s = span(pts, i, closed);
    for (let k = 1; k <= per; k++) out.push(cubic(s, k / per));
  }
  return out;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

export const polyLength = (poly: readonly Pt[]): number =>
  poly.slice(1).reduce((sum, p, i) => sum + dist(poly[i] ?? p, p), 0);

/** O(n) Point and heading (radians) at fraction `t` of the polyline's length. */
export function pointAlong(
  poly: readonly Pt[],
  t: number,
): { readonly p: Pt; readonly angle: number } {
  let left = Math.min(Math.max(t, 0), 1) * polyLength(poly);
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1] ?? { x: 0, y: 0 };
    const b = poly[i] ?? a;
    const len = dist(a, b);
    if (left <= len || i === poly.length - 1) {
      const k = len === 0 ? 0 : Math.min(left / len, 1);
      return {
        p: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k },
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    left -= len;
  }
  return { p: poly[0] ?? { x: 0, y: 0 }, angle: 0 };
}

export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** O(n) Axis-aligned box around the points. */
export function boundsOf(pts: readonly Pt[]): Bounds {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export const centroid = (pts: readonly Pt[]): Pt => ({
  x: pts.reduce((s, p) => s + p.x, 0) / Math.max(pts.length, 1),
  y: pts.reduce((s, p) => s + p.y, 0) / Math.max(pts.length, 1),
});

const quadAt = (a: Pt, c: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
};

const quadLength = (a: Pt, c: Pt, b: Pt): number =>
  polyLength(Array.from({ length: 25 }, (_, i) => quadAt(a, c, b, i / 24)));

export interface Band {
  readonly d: string;
  readonly taut: boolean;
  readonly poly: readonly Pt[];
}

/**
 * O(1) A strap of length `rest` between `a` and `b`: a straight taut line once its ends are that far
 * apart, otherwise a sagging quadratic arc of the same length (its depth found by bisection).
 */
export function band(a: Pt, b: Pt, rest: number | undefined): Band {
  const gap = dist(a, b);
  if (rest === undefined || gap >= rest * 0.999 || gap === 0)
    return {
      d: `M${r2(a.x)},${r2(a.y)}L${r2(b.x)},${r2(b.y)}`,
      taut: rest !== undefined && gap > 0,
      poly: [a, b],
    };
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const n = { x: -(b.y - a.y) / gap, y: (b.x - a.x) / gap };
  const down = n.y >= 0 ? n : { x: -n.x, y: -n.y };
  let lo = 0;
  let hi = rest;
  for (let i = 0; i < 30; i++) {
    const h = (lo + hi) / 2;
    if (quadLength(a, { x: mid.x + down.x * h, y: mid.y + down.y * h }, b) < rest) lo = h;
    else hi = h;
  }
  const c = { x: mid.x + down.x * lo, y: mid.y + down.y * lo };
  return {
    d: `M${r2(a.x)},${r2(a.y)}Q${r2(c.x)},${r2(c.y)} ${r2(b.x)},${r2(b.y)}`,
    taut: false,
    poly: Array.from({ length: 13 }, (_, i) => quadAt(a, c, b, i / 12)),
  };
}
