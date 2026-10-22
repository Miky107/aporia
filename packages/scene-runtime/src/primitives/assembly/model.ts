import {
  asBoolean,
  asNumber,
  asString,
  isFiniteNumber,
  oneOf,
  RenderError,
  type Props,
} from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import { attachAssembly } from "./attach.js";
import type { Pt } from "./geometry.js";

export const MATERIALS = [
  "tissue",
  "muscle",
  "bone",
  "cartilage",
  "fluid",
  "metal",
  "glass",
  "fiber",
  "ghost",
] as const;
export type Material = (typeof MATERIALS)[number];
const SHAPES = ["outline", "ellipse", "capsule", "band", "tube"] as const;
export type Shape = (typeof SHAPES)[number];
const JOINT_KINDS = ["rotate", "slide", "scale"] as const;
export type JointKind = (typeof JOINT_KINDS)[number];
export type ActiveTone = "accent" | "tension";
/** How a taut band shows: in tension, in accent, or in its own material. */
export type TautTone = ActiveTone | "plain";
export type FlowTone = "accent" | "tension" | "ink";

/** A piece in box units (0..100, one unit on both axes). */
export interface Piece {
  readonly id: string;
  readonly label: string;
  readonly material: Material;
  readonly shape: Shape;
  readonly points: readonly Pt[];
  readonly center?: Pt | undefined;
  readonly radii?: readonly [number, number] | undefined;
  readonly from?: Pt | undefined;
  readonly to?: Pt | undefined;
  readonly fromJoint?: string | undefined;
  readonly toJoint?: string | undefined;
  readonly rest?: number | undefined;
  readonly width: number;
  readonly smooth: boolean;
  /** Corner radius (box units) for a piece with `smooth: false`. */
  readonly round: number;
  /** Capsule: how much it narrows towards `to`, how much each end swells, and whether an end splits in two lobes. */
  readonly taper: number;
  readonly bulbs: readonly [number, number];
  readonly lobes: readonly [number, number];
  /** Ellipse squareness: 2 is the ellipse, up to 8 a rounded box. */
  readonly roundness: number;
  /** Band: expression that decides taut/slack instead of the distance between its ends. */
  readonly taut?: unknown;
  readonly joint?: string | undefined;
  readonly stage?: number | undefined;
  readonly active?: unknown;
  readonly activeTone: ActiveTone;
  readonly tautTone: TautTone;
  /** Boolean or expression; false hides the piece and its callouts. */
  readonly visible?: unknown;
}

export interface Joint {
  readonly id: string;
  readonly kind: JointKind;
  readonly value: unknown;
  readonly pivot: Pt;
  readonly path: readonly Pt[];
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly parent?: string | undefined;
  /** `piece.from`, `piece.to` or `piece`: the pivot sits on that spot of that piece and is never re-centred. */
  readonly pivotAt?: string | undefined;
  /** The written pivot is exact: attachment never moves it. */
  readonly keepPivot: boolean;
}

export interface Variant {
  readonly when: string;
  readonly text: string;
}

export interface Callout {
  readonly target: string;
  readonly text?: string | undefined;
  readonly variants: readonly Variant[];
}

export interface Flow {
  readonly along: string;
  readonly reverse: boolean;
  readonly count: number;
  readonly tone: FlowTone;
  readonly active?: unknown;
  readonly stage?: number | undefined;
}

export interface Note {
  readonly text: string;
  readonly at: Pt;
}

/** An arrow acting on a piece (force, velocity, flux): its length and direction follow the params. */
export interface Force {
  readonly at: string;
  /** Box units from the piece's centre, turning with the piece. */
  readonly offset: Pt;
  /** Degrees, number or expression: 0 right, 90 down, -90 up. */
  readonly angle: unknown;
  /** The angle is measured in the piece's frame, so it turns with the piece's joint. */
  readonly relative: boolean;
  /** Box units, number or expression; 0 hides the arrow, negative flips it. */
  readonly magnitude: unknown;
  /** The longest the arrow gets over the params' range: the frame keeps room for it. */
  readonly max?: number | undefined;
  readonly label?: string | undefined;
  readonly variants: readonly Variant[];
  readonly tone: FlowTone;
  readonly stage?: number | undefined;
  readonly active?: unknown;
}

export interface Assembly {
  readonly id: string;
  readonly pieces: readonly Piece[];
  readonly joints: readonly Joint[];
  readonly callouts: readonly Callout[];
  readonly flows: readonly Flow[];
  readonly notes: readonly Note[];
  readonly forces: readonly Force[];
  readonly step?: number | undefined;
  /** Boolean or expression: whether `ghost` pieces show (a toggle); absent, they always do. */
  readonly showGhost?: unknown;
}

const optNumber = (v: unknown): number | undefined => (isFiniteNumber(v) ? v : undefined);
const optString = (v: unknown): string | undefined =>
  typeof v === "string" && v !== "" ? v : undefined;

/** O(1) `[x, y]` as a point, or undefined when it is not two finite numbers. */
export function ptOf(value: unknown): Pt | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [x, y] = value as unknown[];
  return isFiniteNumber(x) && isFiniteNumber(y) ? { x, y } : undefined;
}

const ptsOf = (value: unknown): Pt[] =>
  Array.isArray(value)
    ? (value as unknown[]).map(ptOf).filter((p): p is Pt => p !== undefined)
    : [];

const clampTo = (v: unknown, fallback: number, lo: number, hi: number): number =>
  Math.min(Math.max(asNumber(v, fallback), lo), hi);

/** O(1) A `[start, end]` pair of factors, each clamped; a single number applies to both ends. */
function pairOf(
  value: unknown,
  fallback: number,
  lo: number,
  hi: number,
): readonly [number, number] {
  if (isFiniteNumber(value))
    return [clampTo(value, fallback, lo, hi), clampTo(value, fallback, lo, hi)];
  const p = ptOf(value);
  return p
    ? [clampTo(p.x, fallback, lo, hi), clampTo(p.y, fallback, lo, hi)]
    : [fallback, fallback];
}

/** Corner radius a cornered piece gets unless it sets one: enough to read as made, not cut out. */
const DEFAULT_ROUND = 1.2;

function radiiOf(value: unknown): readonly [number, number] | undefined {
  const p = ptOf(value);
  return p && p.x > 0 && p.y > 0 ? [p.x, p.y] : undefined;
}

/** What each shape needs before it can be drawn, as a test and the words that name it. */
const NEEDS: Readonly<Record<Shape, readonly [(p: Piece) => boolean, string]>> = {
  outline: [(p) => p.points.length >= 3, "at least 3 points"],
  tube: [(p) => p.points.length >= 2, "at least 2 points"],
  ellipse: [(p) => p.center !== undefined && p.radii !== undefined, "center and radii"],
  capsule: [(p) => p.from !== undefined && p.to !== undefined, "from and to"],
  band: [(p) => p.from !== undefined && p.to !== undefined, "from and to"],
};

/** O(1) The piece's geometry is complete for its shape; RenderError naming what is missing otherwise. */
function assertShape(p: Piece): void {
  const [complete, missing] = NEEDS[p.shape];
  if (!complete(p)) throw new RenderError(`piece ${p.id} (${p.shape}) needs ${missing}`);
}

function parsePiece(r: Props): Piece {
  const id = asString(r["id"], "");
  if (id === "") throw new RenderError("every piece needs an id");
  const piece: Piece = {
    id,
    label: asString(r["label"], id),
    material: oneOf(r["material"], MATERIALS, "tissue"),
    shape: oneOf(r["shape"], SHAPES, "outline"),
    points: ptsOf(r["points"]),
    center: ptOf(r["center"]),
    radii: radiiOf(r["radii"]),
    from: ptOf(r["from"]),
    to: ptOf(r["to"]),
    fromJoint: optString(r["fromJoint"]),
    toJoint: optString(r["toJoint"]),
    rest: optNumber(r["rest"]),
    width: clampTo(r["width"], 3, 0.2, 40),
    smooth: asBoolean(r["smooth"], true),
    round: clampTo(r["round"], DEFAULT_ROUND, 0, 20),
    taper: clampTo(r["taper"], 0, 0, 0.9),
    bulbs: pairOf(r["bulbs"], 1, 0.5, 3),
    lobes: pairOf(r["lobes"], 1, 1, 2),
    roundness: clampTo(r["roundness"], 2, 1, 8),
    taut: r["taut"],
    joint: optString(r["joint"]),
    stage: optNumber(r["stage"]),
    active: r["active"],
    activeTone: oneOf(r["activeTone"], ["accent", "tension"] as const, "tension"),
    tautTone: oneOf(r["tautTone"], ["tension", "accent", "plain"] as const, "tension"),
    visible: r["visible"],
  };
  assertShape(piece);
  return piece;
}

function parseJoint(r: Props): Joint {
  const id = asString(r["id"], "");
  if (id === "") throw new RenderError("every joint needs an id");
  const kind = oneOf(r["kind"], JOINT_KINDS, "rotate");
  const path = ptsOf(r["path"]);
  if (kind === "slide" && path.length < 2)
    throw new RenderError(`slide joint ${id} needs a path of at least 2 points`);
  const pivot = ptOf(r["pivot"]) ?? path[0] ?? { x: 50, y: 50 };
  return {
    id,
    kind,
    value: r["value"],
    pivot,
    path,
    min: optNumber(r["min"]),
    max: optNumber(r["max"]),
    parent: optString(r["parent"]),
    pivotAt: optString(r["pivotAt"]),
    keepPivot: asBoolean(r["keepPivot"], false),
  };
}

const variantsOf = (value: unknown): Variant[] =>
  recordsOf(value).map((v) => ({ when: asString(v["when"], "0"), text: asString(v["text"], "") }));

const parseCallout = (r: Props): Callout => ({
  target: asString(r["target"], ""),
  text: optString(r["text"]),
  variants: variantsOf(r["variants"]),
});

const parseFlow = (r: Props): Flow => ({
  along: asString(r["along"], ""),
  reverse: asBoolean(r["reverse"], false),
  count: Math.min(Math.max(Math.round(asNumber(r["count"], 3)), 1), 6),
  tone: oneOf(r["tone"], ["accent", "tension", "ink"] as const, "accent"),
  active: r["active"],
  stage: optNumber(r["stage"]),
});

const parseNote = (r: Props): Note | undefined => {
  const at = ptOf(r["at"]);
  const text = asString(r["text"], "");
  return at && text !== "" ? { text, at } : undefined;
};

const parseForce = (r: Props): Force => ({
  at: asString(r["at"], ""),
  offset: ptOf(r["offset"]) ?? { x: 0, y: 0 },
  angle: r["angle"] ?? 0,
  relative: asBoolean(r["relative"], false),
  magnitude: r["magnitude"] ?? 0,
  max: optNumber(r["max"]),
  label: optString(r["label"]),
  variants: variantsOf(r["variants"]),
  tone: oneOf(r["tone"], ["accent", "tension", "ink"] as const, "ink"),
  stage: optNumber(r["stage"]),
  active: r["active"],
});

/** O(P + J + C + F) Every reference names an existing piece or joint; RenderError naming the first that does not. */
function assertLinked(a: Assembly): void {
  const pieces = new Set(a.pieces.map((p) => p.id));
  const joints = new Set(a.joints.map((j) => j.id));
  const refs: (readonly [string | undefined, Set<string>, string])[] = [
    ...a.pieces.flatMap(
      (p) =>
        [
          [p.joint, joints, `piece ${p.id} joint`],
          [p.fromJoint, joints, `piece ${p.id} fromJoint`],
          [p.toJoint, joints, `piece ${p.id} toJoint`],
        ] as const,
    ),
    ...a.joints.map((j) => [j.parent, joints, `joint ${j.id} parent`] as const),
    ...a.joints.map((j) => [j.pivotAt?.split(".")[0], pieces, `joint ${j.id} pivotAt`] as const),
    ...a.forces.map((f) => [f.at, pieces, "force at"] as const),
    ...a.callouts.map((c) => [c.target, pieces, "callout target"] as const),
    ...a.flows.map((f) => [f.along, pieces, "flow along"] as const),
  ];
  const bad = refs.find(([ref, known]) => ref !== undefined && !known.has(ref));
  if (bad) throw new RenderError(`${bad[2]} "${String(bad[0])}" names nothing in this assembly`);
}

/** O(P + J + C + F) The assembly as typed parts in box units, its joints attached; RenderError when it cannot be drawn. */
export function parseAssembly(props: Props): Assembly {
  const pieces = recordsOf(props["pieces"]).map(parsePiece);
  if (pieces.length === 0) throw new RenderError("an assembly needs at least one piece");
  const assembly: Assembly = {
    id: asString(props["id"], ""),
    pieces,
    joints: recordsOf(props["joints"]).map(parseJoint),
    callouts: recordsOf(props["callouts"]).map(parseCallout),
    flows: recordsOf(props["flows"]).map(parseFlow),
    notes: recordsOf(props["notes"])
      .map(parseNote)
      .filter((n): n is Note => n !== undefined),
    forces: recordsOf(props["forces"]).map(parseForce),
    step: optNumber(props["step"]),
    showGhost: props["showGhost"],
  };
  assertLinked(assembly);
  return attachAssembly(assembly);
}
