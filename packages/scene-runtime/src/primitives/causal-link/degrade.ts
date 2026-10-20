import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { buildCausal } from "./graph.js";

/** O(V+E) Table rung: one row per link (cause, effect, polarity, strength, delay). */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const graph = buildCausal(props, ctx);
  const labels = new Map(graph.nodes.map((n) => [n.id, n.label]));
  return {
    type: "table",
    id: String(props["id"]),
    columns: [
      { key: "cause", label: "Causa" },
      { key: "effect", label: "Efecto" },
      { key: "polarity", label: "Signo" },
      { key: "strength", label: "Fuerza" },
      { key: "delay", label: "Retardo" },
    ],
    rows: graph.edges.map((e) => ({
      cause: labels.get(e.from) ?? e.from,
      effect: labels.get(e.to) ?? e.to,
      polarity: e.polarity === "+" ? "+" : "−",
      strength: e.strength,
      delay: e.delay,
    })),
  };
}
