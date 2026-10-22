import { asNumber, asString, isRecord, RenderError, type Props } from "../../props/read.js";
import {
  apply,
  boundsOf,
  compose,
  IDENTITY,
  rotateAbout,
  scaleAbout,
  translate,
  type Matrix,
  type Pt,
} from "../assembly/geometry.js";
import { recordsOf } from "../shared/records.js";
import { shapePoints, type Reader } from "./geometry.js";
import type { Part } from "./parts.js";

/** A part in the current pose: its own transform, the one from the drawing's origin, and whether it shows. */
export interface Posed {
  readonly part: Part;
  readonly local: Matrix;
  readonly world: Matrix;
  readonly shown: boolean;
  readonly opacity: number;
}

export type Pose = ReadonlyMap<string, Posed>;

/** O(1) A pair prop whose items may be expressions; `fallback` when absent. */
function pairOf(value: unknown, read: Reader, fallback: Pt): Pt {
  if (!Array.isArray(value)) return fallback;
  const [x, y] = value as unknown[];
  return { x: read(x, fallback.x), y: read(y, fallback.y) };
}

/** O(1) The part's own transform: scale and rotation about the pivot, then the translation. */
export function localMatrix(part: Part, read: Reader): Matrix {
  const t = part.props["transform"];
  if (!isRecord(t)) return IDENTITY;
  const about = pairOf(t["about"], read, { x: 0, y: 0 });
  const shift = pairOf(t["translate"], read, { x: 0, y: 0 });
  const turned = compose(
    rotateAbout(about, read(t["rotate"], 0)),
    scaleAbout(about, read(t["scale"], 1)),
  );
  return compose(translate(shift.x, shift.y), turned);
}

/** O(1) A boolean prop that may be an expression (0 is false); `true` when absent. */
export function isOn(value: unknown, read: Reader): boolean {
  if (value === undefined) return true;
  return typeof value === "boolean" ? value : read(value, 1) !== 0;
}

/** O(parts) Every part posed at the params: transforms compose down the groups, a hidden group hides its children. */
export function poseOf(parts: readonly Part[], read: Reader, answered: boolean): Pose {
  const pose = new Map<string, Posed>();
  const visit = (part: Part, parent: Matrix, parentShown: boolean): void => {
    const local = localMatrix(part, read);
    const world = compose(parent, local);
    const withheld = part.props["reveal"] === true && !answered;
    const shown = parentShown && !withheld && isOn(part.props["visible"], read);
    const opacity = Math.min(Math.max(read(part.props["opacity"], 1), 0), 1);
    if (!pose.has(part.id)) pose.set(part.id, { part, local, world, shown, opacity });
    for (const child of part.children) visit(child, world, shown);
  };
  for (const part of parts) visit(part, IDENTITY, true);
  return pose;
}

/** O(size of the subtree) Points that bound a part and its children in drawing coordinates. */
export function worldPoints(id: string, pose: Pose, read: Reader): Pt[] {
  const posed = pose.get(id);
  if (!posed) return [];
  const own = shapePoints(posed.part, read).map((p) => apply(posed.world, p));
  return [...own, ...posed.part.children.flatMap((c) => worldPoints(c.id, pose, read))];
}

/** O(size of the subtree) Centre of a part's bounds in drawing coordinates; undefined when it draws nothing. */
export function partCentre(id: string, pose: Pose, read: Reader): Pt | undefined {
  const pts = worldPoints(id, pose, read);
  if (pts.length === 0) return undefined;
  const b = boundsOf(pts);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** O(anchors) Each anchor where its part has carried it; RenderError when it rides a part that does not exist. */
export function anchorsOf(props: Props, pose: Pose): Map<string, Pt> {
  const anchors = new Map<string, Pt>();
  for (const a of recordsOf(props["anchors"])) {
    const id = asString(a["id"], "");
    const part = asString(a["part"], "");
    const posed = pose.get(part);
    if (!posed)
      throw new RenderError(`illustration anchor ${id} rides part ${part}, which does not exist`);
    const [x, y] = Array.isArray(a["at"]) ? (a["at"] as unknown[]) : [];
    if (!anchors.has(id))
      anchors.set(id, apply(posed.world, { x: asNumber(x, 0), y: asNumber(y, 0) }));
  }
  return anchors;
}

/** A link between two anchors as drawn now. */
export interface LinkLine {
  readonly id: string;
  readonly props: Props;
  readonly from: Pt;
  readonly to: Pt;
  readonly shown: boolean;
}

/** O(links) Every link between its anchors; RenderError when one names an anchor that does not exist. */
export function linksOf(
  props: Props,
  anchors: ReadonlyMap<string, Pt>,
  read: Reader,
  answered: boolean,
): LinkLine[] {
  return recordsOf(props["links"]).map((l) => {
    const id = asString(l["id"], "");
    const ends = [asString(l["from"], ""), asString(l["to"], "")].map((a) => {
      const at = anchors.get(a);
      if (!at)
        throw new RenderError(`illustration link ${id} names anchor ${a}, which does not exist`);
      return at;
    });
    const withheld = l["reveal"] === true && !answered;
    const [from = { x: 0, y: 0 }, to = from] = ends;
    return { id, props: l, from, to, shown: !withheld && isOn(l["visible"], read) };
  });
}

const DEFAULT_COILS = 8;
/** Share of a spring's length left straight at each end. */
const LEAD = 0.12;

/** O(coils) A spring's zigzag between two points: straight leads, then `coils` teeth of the given amplitude. */
export function springPoints(from: Pt, to: Pt, coils: number | undefined, amplitude: number): Pt[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const n = Math.round(Math.min(Math.max(coils ?? DEFAULT_COILS, 2), 40));
  const at = (t: number, side: number): Pt => ({
    x: from.x + dx * t + nx * side * amplitude,
    y: from.y + dy * t + ny * side * amplitude,
  });
  const teeth = Array.from({ length: 2 * n }, (_, k) =>
    at(LEAD + ((1 - 2 * LEAD) * (k + 0.5)) / (2 * n), k % 2 === 0 ? 1 : -1),
  );
  return [from, at(LEAD, 0), ...teeth, at(1 - LEAD, 0), to];
}
