import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { pointedInto } from "../callouts/column.js";
import type { RenderCtx } from "../types.js";
import { drawGraph } from "./draw.js";
import { parseGraph } from "./graph.js";
import type { Orientation } from "./layout.js";
import { isWide } from "./placement.js";

/**
 * Wide canvases lay the graph out left to right first, and so does a graph whose callouts sit in a band under it; tall
 * ones top to bottom, and so does a graph whose nodes callouts in a column point at, so the leaders from the column on
 * its right reach each node without crossing the others.
 */
const orientationsFor = (id: string, ctx: RenderCtx, band: boolean): readonly Orientation[] =>
  band || (isWide(ctx.width, ctx.height) && !pointedInto(id, ctx)) ? ["LR", "TB"] : ["TB", "LR"];

/** O(V+E) The graph, keyed by id, with edges beneath nodes and labels above; `band` when its callouts go under it. */
export function renderGraphNodes(props: Props, ctx: RenderCtx, band = false): VNode[] {
  const id = asString(props["id"], "");
  const graph = parseGraph(props);
  const body = drawGraph(graph, ctx, {
    orientations: orientationsFor(id, ctx, band),
    emphasis: "neighbors",
    bottom: 0,
  });
  return [h("g", { "data-key": id, "data-primitive": "graph-nodes", "data-id": id }, body)];
}
