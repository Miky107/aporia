import { messagesOf } from "../../i18n/messages.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { buildCausal } from "./graph.js";

/** O(V+E) TODO(R-11 §7): `causal-link` is not in contracts/ yet, so its sentence is local. */
export function describeCausalLink(props: Props, _derived: Derived, ctx: RenderCtx): string {
  const graph = buildCausal(props, ctx);
  const negative = graph.edges.filter((e) => e.polarity === "-").length;
  return messagesOf(ctx.lang).causal(graph.nodes.length, graph.edges.length, negative);
}
