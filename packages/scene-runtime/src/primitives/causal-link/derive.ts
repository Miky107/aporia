import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { buildCausal } from "./graph.js";

/** O(V+E) Counts of the chain: nodes, links, negative links and links ignored to break cycles. */
export function deriveCausalLink(props: Props, ctx: RenderCtx): Derived {
  const graph = buildCausal(props, ctx);
  return {
    nodes: graph.nodes.length,
    links: graph.edges.length,
    negative: graph.edges.filter((e) => e.polarity === "-").length,
    broken: graph.layering.broken,
  };
}
