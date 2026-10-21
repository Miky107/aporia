/** Organic outlines from a few numbers: capsules that taper, swell and split at their ends, superellipses, filleted corners. */
import { sampleSmooth, smoothPath, type Pt } from "./geometry.js";
import type { Piece } from "./model.js";

/** How a contour's points are joined: a curve through them, or straight edges with rounded corners. */
export interface Contour {
  readonly pts: readonly Pt[];
  readonly closed: boolean;
  readonly smooth: boolean;
  /** Corner radius in the contour's units when `smooth` is false; 0 keeps sharp corners. */
  readonly round: number;
}

/** Capsule ends: how much each end swells over the shaft (1 = flush) and whether it splits into two lobes. */
export interface CapsuleEnds {
  readonly taper: number;
  readonly bulbs: readonly [number, number];
  readonly lobes: readonly [number, number];
}

const SUPER_SAMPLES = 32;
/** Angles of a cap, from one flank of the shaft round the tip to the other. */
const CAP_STEPS = [90, 60, 30, 0, -30, -60, -90] as const;
/** Depth and width of the notch between two lobes, as a share of the cap radius and in radians. */
const NOTCH_DEPTH = 0.28;
const NOTCH_WIDTH = 0.32;

const r2 = (n: number): string => String(Math.round(n * 100) / 100);
const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

/** O(1) A cap radius at angle `theta` from the tip; two lobes dent it in the middle. */
const capRadius = (r: number, theta: number, lobes: number): number =>
  lobes >= 1.5 ? r * (1 - NOTCH_DEPTH * Math.exp(-((theta / NOTCH_WIDTH) ** 2))) : r;

/**
 * O(1) A closed outline around the axis `a -> b`: a shaft `width` thick that narrows by `taper` towards `b`, each end a
 * round cap swollen by its bulb factor and dented into two lobes when asked. The points are meant for a smooth curve.
 */
export function capsulePoints(a: Pt, b: Pt, width: number, ends: CapsuleEnds): Pt[] {
  const len = Math.max(dist(a, b), 1e-6);
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const at = (s: number, t: number): Pt => ({
    x: a.x + u.x * s - u.y * t,
    y: a.y + u.y * s + u.x * t,
  });
  const h0 = width / 2;
  const h1 = h0 * (1 - Math.min(Math.max(ends.taper, 0), 0.9));
  const r0 = Math.min(h0 * ends.bulbs[0], len / 2);
  const r1 = Math.min(h1 * ends.bulbs[1], len / 2);
  const neck0 = Math.min(r0 * 1.8, len * 0.4);
  const neck1 = Math.max(len - r1 * 1.8, len * 0.6);
  const shaft = [0, 1 / 3, 2 / 3, 1].map((k) => neck0 + (neck1 - neck0) * k);
  const half = (s: number): number => h0 + (h1 - h0) * (s / len);
  const cap = (centre: number, r: number, lobes: number, flip: number): Pt[] =>
    CAP_STEPS.map((deg) => {
      const th = (deg * Math.PI) / 180;
      const rr = capRadius(r, th, lobes);
      return at(centre + flip * rr * Math.cos(th), flip * rr * Math.sin(th));
    });
  return [
    ...shaft.map((s) => at(s, half(s))),
    ...cap(len - r1, r1, ends.lobes[1], 1),
    ...[...shaft].reverse().map((s) => at(s, -half(s))),
    ...cap(r0, r0, ends.lobes[0], -1),
  ];
}

/** O(1) `|x/rx|^n + |y/ry|^n = 1` sampled round: n = 2 is the ellipse, larger n squares it off with round corners. */
export function superellipsePoints(c: Pt, r: readonly [number, number], n: number): Pt[] {
  const e = 2 / Math.max(n, 0.5);
  const pow = (v: number): number => Math.sign(v) * Math.abs(v) ** e;
  return Array.from({ length: SUPER_SAMPLES }, (_, i) => {
    const t = (2 * Math.PI * i) / SUPER_SAMPLES;
    return { x: c.x + r[0] * pow(Math.cos(t)), y: c.y + r[1] * pow(Math.sin(t)) };
  });
}

interface Corner {
  readonly into: Pt;
  readonly at: Pt;
  readonly out: Pt;
}

/** O(1) Where the fillet at `v` starts and ends on its two edges: `r` back along each, never past half an edge. */
function corner(prev: Pt, v: Pt, next: Pt, r: number): Corner {
  const d0 = dist(v, prev);
  const d1 = dist(v, next);
  const k = Math.min(r, d0 / 2, d1 / 2);
  const along = (p: Pt, d: number): Pt =>
    d === 0 ? v : { x: v.x + ((p.x - v.x) * k) / d, y: v.y + ((p.y - v.y) * k) / d };
  return { into: along(prev, d0), at: v, out: along(next, d1) };
}

/** O(n) The corners a polygon rounds: every vertex of a loop, the inner ones of an open line. */
function corners(pts: readonly Pt[], closed: boolean, r: number): Corner[] {
  const n = pts.length;
  const pick = (i: number): Pt => pts[((i % n) + n) % n] ?? { x: 0, y: 0 };
  const idx = closed ? pts.map((_, i) => i) : pts.slice(1, -1).map((_, i) => i + 1);
  return idx.map((i) => corner(pick(i - 1), pick(i), pick(i + 1), r));
}

const P = (p: Pt): string => `${r2(p.x)},${r2(p.y)}`;

/** O(n) Straight edges whose corners are quarter-curves of radius `r` (sharp when `r` is 0). */
export function filletPath(pts: readonly Pt[], closed: boolean, r: number): string {
  const first = pts[0];
  if (first === undefined) return "";
  const cs = corners(pts, closed, r);
  const turn = (c: Corner): string => `L${P(c.into)}Q${P(c.at)} ${P(c.out)}`;
  if (closed) {
    const [c0, ...rest] = cs;
    if (c0 === undefined) return "";
    return `M${P(c0.out)}${rest.map(turn).join("")}${turn(c0)}Z`;
  }
  const last = pts[pts.length - 1] ?? first;
  return `M${P(first)}${cs.map(turn).join("")}L${P(last)}`;
}

const quad = (c: Corner, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * c.into.x + 2 * u * t * c.at.x + t * t * c.out.x,
    y: u * u * c.into.y + 2 * u * t * c.at.y + t * t * c.out.y,
  };
};

/** O(n) The filleted outline as a polyline (a loop ends where it starts). */
export function filletSamples(pts: readonly Pt[], closed: boolean, r: number): Pt[] {
  const cs = corners(pts, closed, r).flatMap((c) => [0, 0.25, 0.5, 0.75, 1].map((t) => quad(c, t)));
  if (closed) return cs.length > 0 ? [...cs, cs[0] as Pt] : [];
  const first = pts[0];
  const last = pts[pts.length - 1];
  return first === undefined || last === undefined ? [] : [first, ...cs, last];
}

/** O(n) The contour as an SVG path, its points mapped first (box units to pixels). */
export function contourPath(c: Contour, map: (p: Pt) => Pt, scale: number): string {
  const pts = c.pts.map(map);
  return c.smooth ? smoothPath(pts, c.closed) : filletPath(pts, c.closed, c.round * scale);
}

/** O(n) The contour as a polyline in its own units. */
export function contourSamples(c: Contour): Pt[] {
  return c.smooth ? sampleSmooth(c.pts, c.closed) : filletSamples(c.pts, c.closed, c.round);
}

/** O(1) A plain ellipse draws as an `<ellipse>`; every other solid or channel as a contour in box units. */
export const isPlainEllipse = (piece: Piece): boolean =>
  piece.shape === "ellipse" && piece.roundness === 2;

/** O(V) The rest-pose outline of a solid or channel in box units; undefined for a band, whose ends move on their own. */
export function contourOf(piece: Piece): Contour | undefined {
  const at = { x: 0, y: 0 };
  switch (piece.shape) {
    case "band":
      return undefined;
    case "ellipse":
      return {
        pts: superellipsePoints(piece.center ?? at, piece.radii ?? [1, 1], piece.roundness),
        closed: true,
        smooth: false,
        round: 0,
      };
    case "capsule":
      return {
        pts: capsulePoints(piece.from ?? at, piece.to ?? at, piece.width, piece),
        closed: true,
        smooth: true,
        round: 0,
      };
    default:
      return {
        pts: piece.points,
        closed: piece.shape === "outline",
        smooth: piece.smooth,
        round: piece.round,
      };
  }
}
