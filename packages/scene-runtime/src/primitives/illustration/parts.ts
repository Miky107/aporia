import { ILLUSTRATION_LIMITS } from "@aporia/core";
import { asString, isFiniteNumber, RenderError, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";

export const ELEMENTS = [
  "path",
  "rect",
  "circle",
  "ellipse",
  "polygon",
  "polyline",
  "line",
  "text",
  "group",
] as const;
export type Element = (typeof ELEMENTS)[number];

/** One drawn part of an illustration, its group children already read. `props` keeps the raw entry. */
export interface Part {
  readonly id: string;
  readonly el: Element;
  readonly label: string;
  readonly props: Props;
  readonly children: readonly Part[];
}

/**
 * SCENES §4.1 limits, shared with core: core rejects a spec past them, and these checks are the guard behind it. A part
 * past them throws, so the scene degrades to the parts table instead of drawing something unbounded or unsafe.
 */
const {
  maxParts: MAX_PARTS,
  maxDepth: MAX_DEPTH,
  maxPathChars: MAX_PATH_CHARS,
  pathData: PATH_DATA,
} = ILLUSTRATION_LIMITS;

interface Budget {
  parts: number;
  pathChars: number;
}

const elementOf = (value: unknown, id: string): Element => {
  const el = ELEMENTS.find((e) => e === value);
  if (el === undefined)
    throw new RenderError(`illustration part ${id}: el must be one of ${ELEMENTS.join(", ")}`);
  return el;
};

/** O(d) Counts a part against the limits and checks its path data; RenderError past any limit. */
function spend(budget: Budget, raw: Props, id: string): void {
  budget.parts += 1;
  if (budget.parts > MAX_PARTS)
    throw new RenderError(`illustration has more than ${String(MAX_PARTS)} parts`);
  const d = raw["d"];
  if (typeof d !== "string") return;
  if (!PATH_DATA.test(d))
    throw new RenderError(
      `illustration part ${id}: path data may hold only M L H V C S Q T A Z and numbers`,
    );
  budget.pathChars += d.length;
  if (budget.pathChars > MAX_PATH_CHARS)
    throw new RenderError(
      `illustration has more than ${String(MAX_PATH_CHARS)} characters of path data`,
    );
}

/** O(parts) The parts at one nesting level and below; recursion is bounded by MAX_DEPTH. */
function readLevel(value: unknown, depth: number, budget: Budget): Part[] {
  const raws = recordsOf(value);
  if (raws.length > 0 && depth > MAX_DEPTH)
    throw new RenderError(`illustration groups nest deeper than ${String(MAX_DEPTH)} levels`);
  return raws.map((raw) => {
    const id = asString(raw["id"], "");
    if (id === "") throw new RenderError("every illustration part needs an id");
    const el = elementOf(raw["el"], id);
    spend(budget, raw, id);
    const children = el === "group" ? readLevel(raw["children"], depth + 1, budget) : [];
    return { id, el, label: asString(raw["label"], ""), props: raw, children };
  });
}

/** O(parts + path chars) The part tree of an illustration, checked against the limits. */
export function partsOf(props: Props): Part[] {
  const parts = readLevel(props["parts"], 0, { parts: 0, pathChars: 0 });
  if (parts.length === 0) throw new RenderError("illustration.parts must list at least one part");
  return parts;
}

/** O(parts) Every part in drawing order, each group right before its children. */
export function flatten(parts: readonly Part[]): Part[] {
  return parts.flatMap((p) => [p, ...flatten(p.children)]);
}

/** The drawing's own coordinate space. */
export interface View {
  readonly w: number;
  readonly h: number;
}

/** O(1) `[width, height]` of the drawing; RenderError when absent or not positive. */
export function viewOf(props: Props): View {
  const value = props["viewBox"];
  const [w, h] = Array.isArray(value) ? (value as unknown[]) : [];
  if (!isFiniteNumber(w) || !isFiniteNumber(h) || w <= 0 || h <= 0)
    throw new RenderError("illustration.viewBox must be [width, height] above 0");
  return { w, h };
}
