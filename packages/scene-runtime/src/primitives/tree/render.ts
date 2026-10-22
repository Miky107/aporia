import { asNumber, asString, type Props } from "../../props/read.js";
import { h, round, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color, SURFACE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import {
  FONT_SIZE,
  layoutTree,
  LINE_H,
  shownOf,
  type Layout,
  type Orientation,
  type Placed,
} from "./layout.js";
import { buildTree, type Tree, type TreeNode } from "./structure.js";

/** Nodes deeper than this are not drawn; a node at the limit shows how many children it folds away. */
export const limitOf = (props: Props): number =>
  Math.max(Math.floor(asNumber(props["collapsedBelow"], Number.POSITIVE_INFINITY)), 0);

/** Root at the top unless the spec asks for the root at the left. */
export const orientationOf = (props: Props): Orientation =>
  props["orientation"] === "horizontal" ? "horizontal" : "vertical";

const n = (value: number): string => String(round(value));

/** Elbow from the parent's bottom to the child's top (vertical) or the parent's right to the child's left. */
function elbow(parent: Placed, child: Placed, layout: Layout): string {
  const { boxW, boxH } = layout;
  if (layout.orientation === "horizontal") {
    const x1 = parent.cx + boxW / 2;
    const x2 = child.cx - boxW / 2;
    const mid = (x1 + x2) / 2;
    return `M${n(x1)} ${n(parent.top + boxH / 2)}H${n(mid)}V${n(child.top + boxH / 2)}H${n(x2)}`;
  }
  const y1 = parent.top + boxH;
  const mid = (y1 + child.top) / 2;
  return `M${n(parent.cx)} ${n(y1)}V${n(mid)}H${n(child.cx)}V${n(child.top)}`;
}

/** O(V) Elbow connectors from each shown parent to its shown children. */
function edgeNodes(tree: Tree, limit: number, layout: Layout): VNode[] {
  return shownOf(tree, limit).flatMap((node) => {
    const child = layout.at.get(node.id);
    const parent = node.parent === undefined ? undefined : layout.at.get(node.parent);
    if (!child || !parent) return [];
    return [
      h("path", {
        d: elbow(parent, child, layout),
        fill: "none",
        stroke: color("muted"),
        "stroke-width": 1,
      }),
    ];
  });
}

/** `(+k)` under a folded box (vertical) or right after it (horizontal). */
function foldMark(placed: Placed, layout: Layout): VNode {
  const side = layout.orientation === "horizontal";
  const attrs = side
    ? {
        x: placed.cx + layout.boxW / 2 + 4,
        y: placed.top + layout.boxH / 2 + 4,
        "text-anchor": "start",
      }
    : { x: placed.cx, y: placed.top + layout.boxH + 13, "text-anchor": "middle" };
  return monoText(
    { ...attrs, "font-size": FONT_SIZE, fill: color("muted") },
    `(+${String(placed.hidden)})`,
  );
}

/** The wrapped label lines, centred in the box. */
function labelNodes(lines: readonly string[], placed: Placed, boxH: number): VNode[] {
  const first = placed.top + boxH / 2 + 4 - ((lines.length - 1) * LINE_H) / 2;
  return lines.map((line, i) =>
    monoText(
      {
        x: placed.cx,
        y: first + i * LINE_H,
        "text-anchor": "middle",
        "font-size": FONT_SIZE,
        fill: color("ink"),
      },
      line,
    ),
  );
}

/** One node: a box with its label wrapped to the box (full text in the tooltip), and `(+k)` by a folded node. */
function nodeNode(node: TreeNode, placed: Placed, layout: Layout): VNode {
  const folded = placed.hidden > 0;
  return h(
    "g",
    { "data-key": node.id, "data-depth": node.depth, "data-folded": folded ? "true" : undefined },
    [
      h("title", {}, [node.label]),
      h("rect", {
        x: placed.cx - layout.boxW / 2,
        y: placed.top,
        width: layout.boxW,
        height: layout.boxH,
        rx: 4,
        fill: SURFACE,
        stroke: color(folded ? "muted" : "ink"),
        "stroke-width": 1,
        "stroke-dasharray": folded ? "3 2" : undefined,
      }),
      ...labelNodes(layout.lines.get(node.id) ?? [node.label], placed, layout.boxH),
      ...(folded ? [foldMark(placed, layout)] : []),
    ],
  );
}

/** O(V) Tidy tree: elbow edges, then boxes; validated structure, RenderError when it cannot fit. */
export function renderTree(props: Props, ctx: RenderCtx): VNode[] {
  const tree = buildTree(props);
  const limit = limitOf(props);
  const layout = layoutTree(tree, limit, ctx, orientationOf(props));
  const nodes = shownOf(tree, limit).flatMap((node) => {
    const placed = layout.at.get(node.id);
    return placed ? [nodeNode(node, placed, layout)] : [];
  });
  const id = asString(props["id"], "tree");
  return [
    h("g", { "data-primitive": "tree", "data-id": id, "data-orientation": layout.orientation }, [
      h("g", {}, edgeNodes(tree, limit, layout)),
      h("g", {}, nodes),
    ]),
  ];
}
