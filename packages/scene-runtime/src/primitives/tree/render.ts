import { asNumber, asString, type Props } from "../../props/read.js";
import { h, round, type VNode } from "../../vdom/index.js";
import { CHAR_W, FONT_SIZE } from "../text-frame/layout.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText } from "../shared/text.js";
import { color, SURFACE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { BOX_H, BOX_PAD, layoutTree, shownOf, type Placed } from "./layout.js";
import { buildTree, type Tree, type TreeNode } from "./structure.js";

/** Nodes deeper than this are not drawn; a node at the limit shows how many children it folds away. */
export const limitOf = (props: Props): number =>
  Math.max(Math.floor(asNumber(props["collapsedBelow"], Number.POSITIVE_INFINITY)), 0);

/** O(V) Elbow connectors from each shown parent down to its shown children. */
function edgeNodes(tree: Tree, limit: number, at: ReadonlyMap<string, Placed>): VNode[] {
  return shownOf(tree, limit).flatMap((node) => {
    const child = at.get(node.id);
    const parent = node.parent === undefined ? undefined : at.get(node.parent);
    if (!child || !parent) return [];
    const y1 = parent.top + BOX_H;
    const y2 = child.top;
    const mid = (y1 + y2) / 2;
    const d = `M${String(round(parent.cx))} ${String(round(y1))}V${String(round(mid))}H${String(round(child.cx))}V${String(round(y2))}`;
    return [h("path", { d, fill: "none", stroke: color("muted"), "stroke-width": 1 })];
  });
}

/** One node: a box with its label (ellipsized to the box, full text in the tooltip), and `(+k)` under a folded node. */
function nodeNode(node: TreeNode, placed: Placed, boxW: number): VNode {
  const folded = placed.hidden > 0;
  const left = placed.cx - boxW / 2;
  const label = ellipsize(node.label, charsFitting(boxW - 2 * BOX_PAD, CHAR_W));
  const text = monoText(
    {
      x: placed.cx,
      y: placed.top + BOX_H / 2 + 4,
      "text-anchor": "middle",
      "font-size": FONT_SIZE,
      fill: color("ink"),
    },
    label,
  );
  const mark = folded
    ? [
        monoText(
          {
            x: placed.cx,
            y: placed.top + BOX_H + 13,
            "text-anchor": "middle",
            "font-size": FONT_SIZE,
            fill: color("muted"),
          },
          `(+${String(placed.hidden)})`,
        ),
      ]
    : [];
  return h(
    "g",
    { "data-key": node.id, "data-depth": node.depth, "data-folded": folded ? "true" : undefined },
    [
      h("title", {}, [node.label]),
      h("rect", {
        x: left,
        y: placed.top,
        width: boxW,
        height: BOX_H,
        rx: 4,
        fill: SURFACE,
        stroke: color(folded ? "muted" : "ink"),
        "stroke-width": 1,
        "stroke-dasharray": folded ? "3 2" : undefined,
      }),
      text,
      ...mark,
    ],
  );
}

/** O(V) Tidy tree drawn top-down: elbow edges, then boxes; validated structure, RenderError when it cannot fit. */
export function renderTree(props: Props, ctx: RenderCtx): VNode[] {
  const tree = buildTree(props);
  const limit = limitOf(props);
  const layout = layoutTree(tree, limit, ctx.width, ctx.height);
  const nodes = shownOf(tree, limit).flatMap((node) => {
    const placed = layout.at.get(node.id);
    return placed ? [nodeNode(node, placed, layout.boxW)] : [];
  });
  const id = asString(props["id"], "tree");
  return [
    h("g", { "data-primitive": "tree", "data-id": id }, [
      h("g", {}, edgeNodes(tree, limit, layout.at)),
      h("g", {}, nodes),
    ]),
  ];
}
