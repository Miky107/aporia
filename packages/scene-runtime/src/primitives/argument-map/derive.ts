import type { Props } from "../../props/read.js";
import type { Derived } from "../types.js";
import { buildGraph, unsupportedGrounds } from "./graph.js";

/** O(V+E) Counts of the map; `unsupported` is the number of grounds without a warrant (contract-derived). */
export function deriveArgumentMap(props: Props): Derived {
  const graph = buildGraph(props);
  return {
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    layers: graph.layering.layers.length,
    unsupported: unsupportedGrounds(graph).length,
    broken: graph.layering.broken,
  };
}
