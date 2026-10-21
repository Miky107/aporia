/** Bands (tendons, cords, straps) whose ends come to rest on nothing: drawn off the pieces they hold, or left behind as those pieces move. */
import { isSolid, outlineOf, pointGap, type Outline } from "./contact.js";
import { apply, type Pt } from "./geometry.js";
import { matrixOf, neutralOf, poseFrom, sweepOf, type Pose } from "./kinematics.js";
import type { Assembly, Piece } from "./model.js";

/** A band end drawn this far (box units) from every solid was drawn off the pieces it should hold. */
export const REST_REACH = 8;
/** Past its gap as drawn, a band end may drift this far (box units) as a joint moves before it reads as left behind. */
export const DRIFT = 3;
/** A gap this small is touching, however little the drawn gap was. */
const TOUCH = 3;

interface Stand {
  readonly pose: Pose;
  readonly solids: readonly Outline[];
}

/** O(J * S) The poses a band is read at: as drawn, then each joint alone at the limits and the middle of its sweep. */
function posesOf(a: Assembly): Pose[] {
  return [
    poseFrom(a, neutralOf),
    ...a.joints.flatMap((j) =>
      sweepOf(j).map((v) => poseFrom(a, (k) => (k.id === j.id ? v : neutralOf(k)))),
    ),
  ];
}

/** O(P * V) Every solid's outline carried to the pose by the joint it rides. */
function solidsAt(a: Assembly, pose: Pose): Outline[] {
  return a.pieces.flatMap((p) => {
    const o = isSolid(p) ? outlineOf(p) : undefined;
    if (!o) return [];
    const m = matrixOf(pose, p.joint);
    return [{ pts: o.pts.map((pt) => apply(m, pt)), closed: o.closed }];
  });
}

/** O(1) Where each end of a band stands in the pose: carried by the joint it rides (its own, else the band's), if any. */
function endsAt(band: Piece, pose: Pose): Pt[] {
  const ends: [Pt | undefined, string | undefined][] = [
    [band.from, band.fromJoint ?? band.joint],
    [band.to, band.toJoint ?? band.joint],
  ];
  return ends.flatMap(([at, joint]) => (at ? [apply(matrixOf(pose, joint), at)] : []));
}

/** O(B * V) How far each end of a band stands from the nearest solid in the pose (from, then to). */
const gapsAt = (band: Piece, { pose, solids }: Stand): number[] =>
  endsAt(band, pose).map((e) => Math.min(...solids.map((o) => pointGap(e, o))));

/** O(S) An end stands off the pieces when it was drawn clear of them, or drifts from where it rested as joints move. */
const strands = (rest: readonly number[], posed: readonly (readonly number[])[]): boolean =>
  rest.some(
    (g0, k) =>
      g0 > REST_REACH || posed.some((gaps) => (gaps[k] ?? 0) > Math.max(g0, TOUCH) + DRIFT),
  );

/**
 * O(P * J * S * (B * V)) Ids of the bands with an end drawn clear of every solid piece, or that drifts off the solids by
 * more than `DRIFT` as any one joint turns to the limits or middle of its sweep: a ligament drawn off the bones, or left
 * standing where a bone was because the end is too far from the bone for the runtime to fasten it (`fromJoint`,
 * `toJoint`). Nothing to judge without a solid.
 */
export function strandedBands(a: Assembly): string[] {
  const bands = a.pieces.filter((p) => p.shape === "band" && p.from && p.to);
  if (bands.length === 0) return [];
  const stands = posesOf(a).map((pose): Stand => ({ pose, solids: solidsAt(a, pose) }));
  const [rest, ...moved] = stands;
  if (!rest || stands.every((s) => s.solids.length === 0)) return [];
  return bands
    .filter((band) =>
      strands(
        gapsAt(band, rest),
        moved.map((s) => gapsAt(band, s)),
      ),
    )
    .map((band) => band.id);
}
