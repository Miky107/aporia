import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";

const idOf = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * O(V) Rung `graph-nodes`: every node, and one directed edge from each parent to its child. Works on the raw props
 * (no validation) so the fallback itself never throws; the graph renderer checks what it draws.
 */
export function toGraphNodes(props: Props): Props {
  const records = recordsOf(props["nodes"]);
  return {
    type: "graph-nodes",
    id: asString(props["id"], "tree"),
    nodes: records.map((r) => ({ id: idOf(r["id"]), label: asString(r["label"], idOf(r["id"])) })),
    edges: records
      .filter((r) => typeof r["parent"] === "string")
      .map((r) => ({ from: idOf(r["parent"]), to: idOf(r["id"]), directed: true })),
    layout: "layered",
  };
}
