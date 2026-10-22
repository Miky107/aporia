import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { buildGraph } from "./graph.js";

/** O(V+E) sentence of the contract template, over the grounds and rebuttals of the built graph. */
export function describeArgumentMap(props: Props, derived: Derived, ctx: RenderCtx): string {
  const graph = buildGraph(props);
  return message(
    "describe.argument-map",
    {
      grounds: graph.nodes.filter((n) => n.role === "ground"),
      rebuttals: graph.nodes.filter((n) => n.role === "rebuttal"),
      derived,
    },
    ctx.locale,
  );
}
