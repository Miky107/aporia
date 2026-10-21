import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";
import { readAutomaton } from "./automaton.js";

/** Accepting states keep their marking in the graph rung, where there is no ring, as a label suffix. */
const ACCEPTING: Readonly<Record<Lang, string>> = { en: " (accepting)", es: " (aceptante)" };

/** O(S+T) Graph rung: states as nodes (accepting ones labelled as such), symbols as edge labels, the current state selected when it is a known state. */
export function toGraphNodes(props: Props, ctx: RenderCtx): Props {
  const a = readAutomaton(props);
  const nodes = recordsOf(props["states"]).map((s) => {
    const id = asString(s["id"], "");
    const accepting = a.states.some((st) => st.id === id && st.accepting);
    return { id, label: accepting ? `${id}${ACCEPTING[ctx.lang]}` : id };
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
