/** Where two pieces of an assembly touch, and whether a joint keeps them touching as it moves. */
import { apply, centroid, polyLength, rotateAbout, type Pt } from "./geometry.js";
import type { Assembly, Joint, Material, Piece } from "./model.js";
import { contourOf } from "./shapes.js";

/** A piece outline in box units at rest: a loop (solid) or an open line (channel). */
export interface Outline {
  readonly pts: readonly Pt[];
  readonly closed: boolean;
}

/** Two pieces a joint holds together: one riding the joint, one that stays put while it moves. */
export interface Contact {
  readonly rider: Piece;
  readonly fixed: Piece;
  /** Box units between the two outlines at rest; 0 when they overlap. */
  readonly gap: number;
  /** The rider's outline point nearest the fixed piece at rest: the one that must stay attached. */
  readonly point: Pt;
}

/** A contact may open or close by this much (box units) across a joint's sweep and still read as attached. */
export const TOLERANCE = 1.5;
/** Soft materials give way; a joint is read against a rigid neighbour first. */
const SOFT: ReadonlySet<Material> = new Set(["tissue", "muscle", "fluid"]);
/** Sweep of a rotation that sets no limits, in degrees. */
const FREE_SWEEP = [-90, -45, 0, 45, 90] as const;

const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

/** O(1) A drawn solid or channel; bands and ghosts do not hold a joint. */
export const isSolid = (p: Piece): boolean => p.shape !== "band" && p.material !== "ghost";

/** O(V) The piece's rest outline; undefined for a band. */
export function outlineOf(piece: Piece): Outline | undefined {
  const c = contourOf(piece);
  return c && c.pts.length > 0 ? { pts: c.pts, closed: c.closed } : undefined;
}

/** O(1) Distance from `p` to the segment `a -> b`. */
function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0), 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** O(n) Even-odd test of `p` against a closed polygon. */
function inside(p: Pt, poly: readonly Pt[]): boolean {
  let hit = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length] ?? a;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      hit = !hit;
  });
  return hit;
}

/** O(n) Distance from `p` to an outline; 0 inside a solid. */
export function pointGap(p: Pt, o: Outline): number {
  if (o.closed && inside(p, o.pts)) return 0;
  const n = o.pts.length;
  const edges = o.closed ? n : n - 1;
  let best = n === 1 && o.pts[0] ? dist(p, o.pts[0]) : Infinity;
  for (let i = 0; i < edges; i += 1)
    best = Math.min(best, segDist(p, o.pts[i] as Pt, o.pts[(i + 1) % n] as Pt));
  return best;
}

/** O(n*m) Box units between two outlines; 0 when one reaches into the other. */
export function outlineGap(a: Outline, b: Outline): number {
  return Math.min(...a.pts.map((p) => pointGap(p, b)), ...b.pts.map((p) => pointGap(p, a)));
}

/** O(n) Area of a solid (shoelace), or length times width of a channel; never below 1. */
function sizeOf(piece: Piece, o: Outline): number {
  if (!o.closed) return Math.max(polyLength(o.pts) * piece.width, 1);
  const twice = o.pts.reduce((s, p, i) => {
    const q = o.pts[(i + 1) % o.pts.length] ?? p;
    return s + p.x * q.y - q.x * p.y;
  }, 0);
  return Math.max(Math.abs(twice) / 2, 1);
}

/** O(V) How much room a piece takes: the area of a solid, length times width of a channel; 0 for a band. */
export function pieceSize(piece: Piece): number {
  const o = outlineOf(piece);
  return o === undefined ? 0 : sizeOf(piece, o);
}

/** O(J) Ids of the joints that ride `id`, directly or through other joints. */
export function descendants(joints: readonly Joint[], id: string): Set<string> {
  const found = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const j of joints) {
      if (
        j.parent !== undefined &&
        (j.parent === id || found.has(j.parent)) &&
        !found.has(j.id) &&
        j.id !== id
      ) {
        found.add(j.id);
        grew = true;
      }
    }
  }
  return found;
}

interface Pair {
  readonly contact: Contact;
  readonly score: number;
  readonly rigid: boolean;
}

/** O(V^2) The rider/fixed pair as a contact when they are close enough for the joint to be holding them. */
function pairOf(rider: Piece, fixed: Piece): Pair | undefined {
  const r = outlineOf(rider);
  const f = outlineOf(fixed);
  if (!r || !f) return undefined;
  const gap = outlineGap(r, f);
  const ar = sizeOf(rider, r);
  const af = sizeOf(fixed, f);
  const reach = Math.max(3, 0.6 * Math.sqrt(Math.min(ar, af)), 0.25 * Math.sqrt(Math.max(ar, af)));
  if (gap > reach) return undefined;
  const point = r.pts.reduce(
    (best, p) => (pointGap(p, f) < pointGap(best, f) ? p : best),
    r.pts[0] as Pt,
  );
  return {
    contact: { rider, fixed, gap, point },
    score: gap / (ar * af) ** 0.25,
    rigid: !SOFT.has(fixed.material),
  };
}

/**
 * O(P^2 * V^2) The contact a rotate joint holds: among its riders and the pieces that stay put while it moves, the
 * closest pair relative to their size, a rigid neighbour first. Undefined when nothing touches what the joint moves.
 */
export function contactOf(a: Assembly, joint: Joint): Contact | undefined {
  const moving = new Set([joint.id, ...descendants(a.joints, joint.id)]);
  const riders = a.pieces.filter((p) => isSolid(p) && p.joint === joint.id);
  const fixed = a.pieces.filter(
    (p) => isSolid(p) && (p.joint === undefined || !moving.has(p.joint)),
  );
  const pairs = riders
    .flatMap((r) => fixed.map((f) => pairOf(r, f)))
    .filter((p): p is Pair => p !== undefined);
  pairs.sort((x, y) => Number(y.rigid) - Number(x.rigid) || x.score - y.score);
  return pairs[0]?.contact;
}

/** O(1) The values a rotation is checked at: its limits, quarters and middle, or a free quarter turn each way. */
export function sweepValues(joint: Joint): number[] {
  if (joint.min === undefined || joint.max === undefined) return [...FREE_SWEEP];
  const { min, max } = joint;
  return [0, 0.25, 0.5, 0.75, 1].map((k) => min + (max - min) * k);
}

/**
 * O(S * V^2) How far the contact opens or closes as the joint turns about `pivot` alone: the largest change in the
 * distance from the rider's contact point to the fixed piece, and a full miss when the rider ploughs into a piece it
 * cleared at rest.
 */
export function variation(c: Contact, pivot: Pt, values: readonly number[]): number {
  const fixed = outlineOf(c.fixed);
  const rider = outlineOf(c.rider);
  if (!fixed || !rider) return 0;
  const rest = pointGap(c.point, fixed);
  return Math.max(
    0,
    ...values.map((v) => {
      const m = rotateAbout(pivot, v);
      const drift = Math.abs(pointGap(apply(m, c.point), fixed) - rest);
      const ploughs =
        c.gap > TOLERANCE &&
        outlineGap({ pts: rider.pts.map((p) => apply(m, p)), closed: rider.closed }, fixed) === 0;
      return ploughs ? Math.max(drift, c.gap) : drift;
    }),
  );
}

interface End {
  readonly at: Pt;
  readonly r: number;
}

/** O(V) The centre of the piece's end nearest `other`: a capsule cap, an ellipse centre, else its nearest outline point. */
export function endCentre(piece: Piece, other: Outline): End | undefined {
  const own = outlineOf(piece);
  if (!own) return undefined;
  if (piece.shape === "ellipse" && piece.center && piece.radii)
    return { at: piece.center, r: Math.min(...piece.radii) };
  if (piece.shape === "capsule" && piece.from && piece.to) {
    const caps = capCentres(piece, piece.from, piece.to);
    return caps.reduce((best, c) => (pointGap(c.at, other) < pointGap(best.at, other) ? c : best));
  }
  return {
    at: own.pts.reduce(
      (best, p) => (pointGap(p, other) < pointGap(best, other) ? p : best),
      own.pts[0] as Pt,
    ),
    r: 0,
  };
}

/** O(1) Both cap centres of a capsule with the radius of each cap (as `capsulePoints` draws them). */
function capCentres(piece: Piece, from: Pt, to: Pt): [End, End] {
  const len = Math.max(dist(from, to), 1e-6);
  const u = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  const h0 = piece.width / 2;
  const h1 = h0 * (1 - Math.min(Math.max(piece.taper, 0), 0.9));
  const r0 = Math.min(h0 * piece.bulbs[0], len / 2);
  const r1 = Math.min(h1 * piece.bulbs[1], len / 2);
  return [
    { at: { x: from.x + u.x * r0, y: from.y + u.y * r0 }, r: r0 },
    { at: { x: to.x - u.x * r1, y: to.y - u.y * r1 }, r: r1 },
  ];
}

const MID: Pt = { x: 50, y: 50 };

/** O(1) A capsule's cap centre, a band's end or a tube's first or last point. */
function endOf(piece: Piece, end: "from" | "to"): Pt | undefined {
  if (piece.shape === "capsule" && piece.from && piece.to)
    return capCentres(piece, piece.from, piece.to)[end === "from" ? 0 : 1].at;
  if (piece.shape === "band") return end === "from" ? piece.from : piece.to;
  return end === "from" ? piece.points[0] : piece.points[piece.points.length - 1];
}

/** O(V) A named spot on a piece: `piece.from` / `piece.to` (a capsule's cap centre, a band or tube end) or `piece` (its centre). */
export function spotOf(piece: Piece, end: "from" | "to" | undefined): Pt {
  const at = end === undefined ? undefined : endOf(piece, end);
  return at ?? piece.center ?? centroid(outlineOf(piece)?.pts ?? [MID]);
}
