import type { Lang } from "../../i18n/lang.js";
import type { Props } from "../../props/read.js";
import { buildGraph, type EdgeKind, type Role } from "./graph.js";
import type { RenderCtx } from "../types.js";

export interface MapLabels {
  readonly relation: Readonly<Record<EdgeKind, string>>;
  readonly role: Readonly<Record<Role, string>>;
  readonly hiddenRow: string;
  readonly hiddenMark: string;
  readonly pending: string;
  readonly columns: Readonly<Record<"id" | "text" | "role" | "relation", string>>;
}

const LABELS: Readonly<Record<Lang, MapLabels>> = {
  en: {
    relation: { support: "supports", rebut: "rebuts" },
    role: { claim: "claim", ground: "ground", warrant: "warrant", rebuttal: "rebuttal" },
    hiddenRow: "(hidden)",
    hiddenMark: "?",
    pending: "to complete",
    columns: { id: "Id", text: "Text", role: "Role", relation: "Relation" },
  },
  es: {
    relation: { support: "apoya", rebut: "refuta" },
    role: { claim: "tesis", ground: "razón", warrant: "garantía", rebuttal: "objeción" },
    hiddenRow: "(oculto)",
    hiddenMark: "¿?",
    pending: "por completar",
    columns: { id: "Id", text: "Texto", role: "Rol", relation: "Relación" },
  },
};

/** The static labels of the argument map in a language. O(1). */
export const labelsOf = (lang: Lang): MapLabels => LABELS[lang];

/** O(V+E) Table rung: one row per node (id, text, role, relation), relations listed as `supports → id`. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const labels = labelsOf(ctx.lang);
  const graph = buildGraph(props);
  const relations = new Map<string, string[]>();
  for (const e of graph.edges) relations.set(e.from, [...(relations.get(e.from) ?? []), `${labels.relation[e.kind]} ${e.to}`]);
  return {
    type: "table",
    id: String(props["id"]),
    columns: [
      { key: "id", label: labels.columns.id },
      { key: "text", label: labels.columns.text },
      { key: "role", label: labels.columns.role },
      { key: "relation", label: labels.columns.relation },
    ],
    rows: graph.nodes.map((n) => ({
      id: n.id,
      text: n.hidden ? labels.hiddenRow : n.text,
      role: labels.role[n.role],
      relation: (relations.get(n.id) ?? []).join("; "),
    })),
  };
}
