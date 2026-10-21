import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { Derived } from "../types.js";

/** O(E) The distinct nodes joined to `id` by an edge in either direction; read leniently, so malformed entries are ignored. */
export function neighborIdsOf(props: Props, id: string): string[] {
  const found = new Set<string>();
  for (const e of recordsOf(props["edges"])) {
    const from = asString(e["from"], "");
    const to = asString(e["to"], "");
    if (from === id && to !== id && to !== "") found.add(to);
    if (to === id && from !== id && from !== "") found.add(from);
  }
  return [...found];
}

/** O(E) `degree`: the neighbours of the selected node, 0 when nothing is selected. Never throws. */
export function deriveGraphNodes(props: Props): Derived {
  const selected = asString(props["selected"], "");
  return { degree: selected === "" ? 0 : neighborIdsOf(props, selected).length };
}
