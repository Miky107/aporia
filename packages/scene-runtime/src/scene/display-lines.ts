import { boxHitsStroke, strokesOf, type Box, type Stroke } from "../primitives/shared/hit.js";
import type { VNode } from "../vdom/index.js";
import type { DisplayProblem } from "./display-types.js";
import { offsetOf, textBoxes, type Offset, type TextBox } from "./text-boxes.js";

/** Primitives whose strokes carry meaning a label must not cover (axes, grids and frames are left out). */
const LINE_PRIMITIVES: ReadonlySet<string> = new Set([
  "segment",
  "vector",
  "curve",
  "prediction-overlay",
]);
const POINT = /([ML])\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g;
/** Share of a text box's height kept at its middle: a stroke grazing the ascender or descender is tolerated. */
const CORE = 0.5;

interface Owned<T> {
  readonly owner: string;
  readonly item: T;
}

interface Found {
  readonly texts: Owned<TextBox>[];
  readonly strokes: Owned<Stroke>[];
}

const num = (value: unknown): number => (typeof value === "number" ? value : Number(value));

/** O(|d|) The straight runs of an absolute M/L path, as the runtime writes curves and ghosts. */
function pathStrokes(d: string): Stroke[] {
  const runs: { x: number; y: number }[][] = [];
  for (const [, command, x, y] of d.matchAll(POINT)) {
    if (command === "M" || runs.length === 0) runs.push([]);
    runs.at(-1)?.push({ x: Number(x), y: Number(y) });
  }
  return runs.flatMap(strokesOf);
}

function strokesOfNode(node: VNode): Stroke[] {
  const a = node.attrs;
  if (node.tag === "line")
    return strokesOf([
      { x: num(a["x1"]), y: num(a["y1"]) },
      { x: num(a["x2"]), y: num(a["y2"]) },
    ]);
  if (node.tag === "path" && (a["fill"] === "none" || a["fill"] === undefined))
    return pathStrokes(String(a["d"] ?? ""));
  return [];
}

/** A halo (stroke painted under the glyphs) keeps a label legible over a line. */
const haloed = (node: VNode): boolean => node.attrs["paint-order"] !== undefined;

/**
 * Where the walk is: the primitive that drew the node, whether its strokes count, whether it was authored (system
 * chrome such as the model chips carries no data-id and cannot be moved by the author), and the translation so far.
 */
interface Walk {
  readonly owner: string;
  readonly lines: boolean;
  readonly authored: boolean;
  readonly at: Offset;
}

function enter(node: VNode, walk: Walk): Walk | undefined {
  const at = offsetOf(node, walk.at);
  if (at === undefined) return undefined;
  const kind = node.attrs["data-primitive"];
  if (kind === undefined) return { ...walk, at };
  const id = node.attrs["data-id"];
  const owner = String(id ?? kind);
  return { owner, lines: LINE_PRIMITIVES.has(String(kind)), authored: id !== undefined, at };
}

const shifted = (stroke: Stroke, { dx, dy }: Offset): Stroke => [
  { x: stroke[0].x + dx, y: stroke[0].y + dy },
  { x: stroke[1].x + dx, y: stroke[1].y + dy },
];

/** O(nodes) Texts and meaningful strokes of the painted tree, each with the id of the primitive that drew it. */
function collect(node: VNode, parent: Walk, found: Found): void {
  const walk = enter(node, parent);
  if (walk === undefined) return;
  if (node.tag === "text") {
    if (walk.authored && !haloed(node))
      found.texts.push(...textBoxes(node, walk.at).map((item) => ({ owner: walk.owner, item })));
    return;
  }
  if (walk.lines)
    found.strokes.push(
      ...strokesOfNode(node).map((s) => ({ owner: walk.owner, item: shifted(s, walk.at) })),
    );
  for (const child of node.children) if (typeof child !== "string") collect(child, walk, found);
}

const core = (b: TextBox): Box => {
  const trim = (b.h * (1 - CORE)) / 2;
  return { left: b.x, top: b.y + trim, right: b.x + b.w, bottom: b.y + b.h - trim };
};

/**
 * O(texts · strokes) Labels drawn across a line of another primitive (a point's label over a cable, a prediction's
 * dashed line through a caption). Texts with a halo and lines of the label's own primitive are left alone.
 */
export function textOverLines(tree: VNode): DisplayProblem[] {
  const found: Found = { texts: [], strokes: [] };
  collect(tree, { owner: "", lines: false, authored: false, at: { dx: 0, dy: 0 } }, found);
  return found.texts.flatMap(({ owner, item }) => {
    const box = core(item);
    const line = found.strokes.find((s) => s.owner !== owner && boxHitsStroke(box, s.item));
    return line
      ? [
          {
            code: "text_over_line" as const,
            message: `the text "${item.text}" sits on a line of ${line.owner}`,
          },
        ]
      : [];
  });
}
