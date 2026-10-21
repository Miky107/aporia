import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { drawGraph } from "./draw.js";
import { parseGraph } from "./graph.js";
import type { Orientation } from "./layout.js";

/** Wide canvases lay the graph out left to right first; tall ones top to bottom. */
const orientationsFor = (ctx: RenderCtx): readonly Orientation[] =>
  ctx.width >= ctx.height ? ["LR", "TB"] : ["TB", "LR"];

/** O(V+E) The graph, keyed by id, with edges beneath nodes and labels above. */
export function renderGraphNodes(props: Props, ctx: RenderCtx): VNode[] {
  const id = asString(props["id"], "");
  const graph = parseGraph(props);
  const body = drawGraph(graph, ctx, {
    orientations: orientationsFor(ctx),
    emphasis: "neighbors",
    bottom: 0,
  });
  return [h("g", { "data-key": id, "data-primitive": "graph-nodes", "data-id": id }, body)];
}
