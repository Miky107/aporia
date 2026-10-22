import { message } from "../../a11y/template.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";
import { readAutomaton } from "./automaton.js";

/** O(S+T) Graph rung: states as nodes (accepting ones keep their marking in the label, as there is no ring), symbols as edge labels, the current state selected when it is a known state. */
export function toGraphNodes(props: Props, ctx: RenderCtx): Props {
  const a = readAutomaton(props);
  const nodes = recordsOf(props["states"]).map((s) => {
    const id = asString(s["id"], "");
    const accepting = a.states.some((st) => st.id === id && st.accepting);
    return {
      id,
      label: accepting ? message("automaton.accepting", { state: id }, ctx.locale) : id,
    };
  });
  const edges = a.transitions.map((t) => ({ from: t.from, to: t.to, label: t.on, directed: true }));
  const known = a.current !== undefined && a.states.some((s) => s.id === a.current);
  return {
    type: "graph-nodes",
    id: asString(props["id"], ""),
    nodes,
    edges,
    ...(known ? { selected: a.current } : {}),
  };
}
