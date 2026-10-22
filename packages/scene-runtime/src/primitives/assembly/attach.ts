/**
 * Joints that keep what they connect attached. The composer places pieces and pivots by eye; a pivot a few units off
 * the shared contact makes a limb or lever swing loose. Before drawing, each rotate joint is re-centred on the contact
 * it holds (a cap centre, the other piece's end, the midpoint of the gap) when that keeps the contact closed across its
 * sweep and the composer's own pivot does not; a joint whose contact piece rides another joint is chained to it; a band
 * end lying on a moving piece rides that piece's joint. Pure and deterministic; an explicit `pivotAt` is never moved.
 */
import type { Pt } from "./geometry.js";
import {
  contactOf,
  descendants,
  endCentre,
  isSolid,
  outlineOf,
  pieceSize,
  pointGap,
  spotOf,
  sweepValues,
  TOLERANCE,
  variation,
  type Contact,
} from "./contact.js";
import type { Assembly, Joint, Piece } from "./model.js";

/** A contact this close at rest means the joint sits on the piece it touches, so it follows that piece's joint. */
const PARENT_GAP = 3;
/** A band end this close to a solid is fastened to it. */
const BAND_NEAR = 2;
const CACHE_MAX = 32;

/** What attachment changes: each joint's pivot and parent, each band end's joint. */
interface Plan {
  readonly joints: ReadonlyMap<string, { readonly pivot: Pt; readonly parent: string | undefined }>;
  readonly ends: ReadonlyMap<
    string,
    { readonly fromJoint: string | undefined; readonly toJoint: string | undefined }
  >;
}

const plans = new Map<string, Plan>();

/** O(1) A `pivotAt` spot resolved to a point; the joint unchanged when it names no piece. */
function pinned(a: Assembly, joint: Joint): Joint {
  if (joint.pivotAt === undefined) return joint;
  const [id, end] = joint.pivotAt.split(".");
  const piece = a.pieces.find((p) => p.id === id);
  return piece
    ? { ...joint, pivot: spotOf(piece, end === "from" || end === "to" ? end : undefined) }
    : joint;
}

/** O(P^2 V^2) A joint with no parent whose contact rides another joint is chained to that joint, the smaller piece following the larger. */
function withParent(a: Assembly, joint: Joint): Joint {
  if (joint.parent !== undefined) return joint;
  const c = contactOf(a, joint);
  const host = c?.fixed.joint;
  if (
    c === undefined ||
    host === undefined ||
    c.gap > PARENT_GAP ||
    pieceSize(c.rider) > pieceSize(c.fixed)
  )
    return joint;
  return host === joint.id || descendants(a.joints, joint.id).has(host)
    ? joint
    : { ...joint, parent: host };
}

/** O(J * P^2 V^2) Parents inferred one joint at a time, so a chain never closes into a cycle. */
function chained(a: Assembly): Assembly {
  return a.joints.reduce<Assembly>(
    (acc, _, i) => ({
      ...acc,
      joints: acc.joints.map((j, n) => (n === i ? withParent(acc, j) : j)),
    }),
    a,
  );
}

/** O(V) Pivots worth trying, best guess first: the composer's, the end centres of both pieces (larger first), the gap's middle. */
function candidates(joint: Joint, c: Contact): Pt[] {
  const fixed = outlineOf(c.fixed);
  const rider = outlineOf(c.rider);
  if (!fixed || !rider) return [joint.pivot];
  const ends = [endCentre(c.fixed, rider), endCentre(c.rider, fixed)].flatMap((e) =>
    e ? [e] : [],
  );
  ends.sort((x, y) => y.r - x.r);
  const near = fixed.pts.reduce((best, p) =>
    Math.hypot(p.x - c.point.x, p.y - c.point.y) <
    Math.hypot(best.x - c.point.x, best.y - c.point.y)
      ? p
      : best,
  );
  return [
    joint.pivot,
    ...ends.map((e) => e.at),
    { x: (near.x + c.point.x) / 2, y: (near.y + c.point.y) / 2 },
  ];
}

/**
 * O(K * S * V^2) The pivot that keeps the joint's contact closed: the first candidate within tolerance, else the
 * steadiest one when it at least halves the composer's drift; otherwise the composer's pivot stays.
 */
function pivotFor(a: Assembly, joint: Joint): Pt {
  if (joint.kind !== "rotate" || joint.pivotAt !== undefined || joint.keepPivot) return joint.pivot;
  const c = contactOf(a, joint);
  if (c === undefined) return joint.pivot;
  const values = sweepValues(joint);
  const scored = candidates(joint, c).map((at) => ({ at, drift: variation(c, at, values) }));
  const fit = scored.find((s) => s.drift <= TOLERANCE);
  if (fit) return fit.at;
  const own = scored[0]?.drift ?? 0;
  const best = scored.reduce((x, y) => (y.drift < x.drift ? y : x));
  return best.drift <= own / 2 && own - best.drift >= TOLERANCE ? best.at : joint.pivot;
}

/** O(P V) The joint a band end rides: the one every solid holding it shares (those containing it first); none when a fixed solid holds it. */
function rideOf(a: Assembly, at: Pt): string | undefined {
  const near = a.pieces.flatMap((p) => {
    const o = isSolid(p) ? outlineOf(p) : undefined;
    const gap = o === undefined ? Infinity : pointGap(at, o);
    return gap <= BAND_NEAR ? [{ p, gap }] : [];
  });
  const holding = near.some((n) => n.gap === 0) ? near.filter((n) => n.gap === 0) : near;
  const joints = new Set(holding.map((n) => n.p.joint));
  return joints.size === 1 ? [...joints][0] : undefined;
}

/** O(P V) A band's free ends fastened to the moving solid they lie on. */
function endsOf(
  a: Assembly,
  piece: Piece,
): { readonly fromJoint: string | undefined; readonly toJoint: string | undefined } {
  if (piece.shape !== "band" || piece.joint !== undefined)
    return { fromJoint: piece.fromJoint, toJoint: piece.toJoint };
  return {
    fromJoint: piece.fromJoint ?? (piece.from ? rideOf(a, piece.from) : undefined),
    toJoint: piece.toJoint ?? (piece.to ? rideOf(a, piece.to) : undefined),
  };
}

/** O(J * P^2 V^2) The attachment plan for an assembly's geometry. */
function planOf(a: Assembly): Plan {
  const linked = chained({ ...a, joints: a.joints.map((j) => pinned(a, j)) });
  return {
    joints: new Map(
      linked.joints.map((j) => [j.id, { pivot: pivotFor(linked, j), parent: j.parent }] as const),
    ),
    ends: new Map(a.pieces.map((p) => [p.id, endsOf(linked, p)] as const)),
  };
}

/** O(P + J) What attachment reads, and nothing the params change, so a slider never re-plans the joints. */
const keyOf = (a: Assembly): string =>
  JSON.stringify([
    a.pieces.map((p) => [
      p.id,
      p.shape,
      p.material,
      p.points,
      p.center,
      p.radii,
      p.from,
      p.to,
      p.width,
      p.taper,
      p.bulbs,
      p.lobes,
      p.roundness,
      p.smooth,
      p.round,
      p.joint,
      p.fromJoint,
      p.toJoint,
    ]),
    a.joints.map((j) => [
      j.id,
      j.kind,
      j.pivot,
      j.pivotAt,
      j.keepPivot,
      j.path,
      j.min,
      j.max,
      j.parent,
    ]),
  ]);

/** O(1) amortised; O(J * P^2 V^2) the first time a geometry is seen. The assembly with its joints attached. */
export function attachAssembly(a: Assembly): Assembly {
  const key = keyOf(a);
  let plan = plans.get(key);
  if (plan === undefined) {
    plan = planOf(a);
    if (plans.size >= CACHE_MAX) plans.delete(plans.keys().next().value as string);
    plans.set(key, plan);
  }
  const { joints, ends } = plan;
  return {
    ...a,
    joints: a.joints.map((j) => ({ ...j, ...joints.get(j.id) })),
    pieces: a.pieces.map((p) => (p.shape === "band" ? { ...p, ...ends.get(p.id) } : p)),
  };
}

/** O(J * P^2 V^2) Rotate joints of an attached assembly whose contact still opens or closes past tolerance as they turn. */
export function detachedJoints(a: Assembly): string[] {
  return a.joints.flatMap((j) => {
    if (j.kind !== "rotate") return [];
    const c = contactOf(a, j);
    return c !== undefined && variation(c, j.pivot, sweepValues(j)) > TOLERANCE ? [j.id] : [];
  });
}

/**
 * O(J * (J + P)) Joints that no piece rides, directly or through a joint chained to them: they turn nothing, so the control
 * bound to one moves nothing of the assembly (a hinge declared but never set as the `joint` of the piece that swings).
 */
export function idleJoints(a: Assembly): string[] {
  const ridden = new Set(
    a.pieces
      .flatMap((p) => [p.joint, p.fromJoint, p.toJoint])
      .filter((id): id is string => id !== undefined),
  );
  return a.joints.flatMap((j) =>
    ridden.has(j.id) || [...descendants(a.joints, j.id)].some((id) => ridden.has(id)) ? [] : [j.id],
  );
}
