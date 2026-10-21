import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { arrowPath, connect, haloText, midpoint, placeLayers, type Box } from "../shared/boxes.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { uiText } from "../shared/text.js";
import { color, SURFACE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { buildCausal, edgeLabel, type CausalEdge, type CausalNode } from "./graph.js";

const SIZES = { maxW: 150, maxH: 28, gap: 12 } as const;
const CHAR = 6.1;

function edgeNode(edge: CausalEdge, boxes: ReadonlyMap<string, Box>, lang: Lang): VNode[] {
  const a = boxes.get(edge.from);
  const b = boxes.get(edge.to);
  if (!a || !b) return [];
  const segment = connect(a, b);
  const negative = edge.polarity === "-";
  const stroke = color(negative ? "tension" : "ink");
  const mid = midpoint(segment);
  return [
    h("g", { "data-key": `link:${edge.from}>${edge.to}`, "data-polarity": edge.polarity }, [
      h("path", {
        d: arrowPath(segment),
        fill: "none",
        stroke,
        "stroke-width": 1 + 3 * edge.strength,
        "stroke-dasharray": negative ? "6 4" : undefined,
      }),
      haloText(mid.x, mid.y, edgeLabel(edge, lang), stroke),
    ]),
  ];
}

function nodeNode(node: CausalNode, box: Box): VNode {
  return h("g", { "data-key": `node:${node.id}` }, [
    h("rect", {
      x: box.x,
      y: box.y,
      width: box.w,
      height: box.h,
      rx: 4,
      fill: SURFACE,
      stroke: color("ink"),
      "stroke-width": 1.25,
    }),
    uiText(
      { x: box.x + box.w / 2, y: box.y + box.h / 2 + 4, "text-anchor": "middle", "font-size": 11 },
      ellipsize(node.label, charsFitting(box.w - 10, CHAR)),
    ),
  ]);
}

/** O(V+E) Cause-to-effect arrows between keyed nodes; thickness is strength, dash and sign text are polarity. */
export function renderCausalLink(props: Props, ctx: RenderCtx): VNode[] {
  const graph = buildCausal(props, ctx);
  const boxes = placeLayers(graph.layering, ctx.width, ctx.height, SIZES);
  const id = asString(props["id"], "");
  const edges = graph.edges.flatMap((e) => edgeNode(e, boxes, ctx.lang));
  const nodes = graph.nodes.flatMap((n) => {
    const box = boxes.get(n.id);
    return box ? [nodeNode(n, box)] : [];
  });
  return [
    h("g", { "data-key": id, "data-primitive": "causal-link", "data-id": id }, [
      h("g", {}, edges),
      h("g", {}, nodes),
    ]),
  ];
}
