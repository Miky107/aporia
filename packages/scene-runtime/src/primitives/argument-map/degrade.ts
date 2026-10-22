import { templateOf, type Locale } from "../../i18n/locale.js";
import type { MessageKey } from "../../i18n/messages.js";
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

/** O(1) The static labels of the argument map in a locale. */
export function labelsOf(locale: Locale): MapLabels {
  const word = (key: MessageKey): string => templateOf(locale, key);
  return {
    relation: { support: word("argument.supports"), rebut: word("argument.rebuts") },
    role: {
      claim: word("argument.claim"),
      ground: word("argument.ground"),
      warrant: word("argument.warrant"),
      rebuttal: word("argument.rebuttal"),
    },
    hiddenRow: word("argument.hiddenRow"),
    hiddenMark: word("argument.hiddenMark"),
    pending: word("argument.pending"),
    columns: {
      id: word("column.id"),
      text: word("column.text"),
      role: word("column.role"),
      relation: word("column.relation"),
    },
  };
}

/** O(V+E) Table rung: one row per node (id, text, role, relation), relations listed as `supports → id`. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const labels = labelsOf(ctx.locale);
  const graph = buildGraph(props);
  const relations = new Map<string, string[]>();
  for (const e of graph.edges)
    relations.set(e.from, [...(relations.get(e.from) ?? []), `${labels.relation[e.kind]} ${e.to}`]);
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
