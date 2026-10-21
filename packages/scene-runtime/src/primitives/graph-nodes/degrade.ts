import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";
import { neighborIdsOf } from "./derive.js";

const COLUMNS: Readonly<Record<Lang, readonly [string, string, string]>> = {
  en: ["Node", "Label", "Neighbors"],
  es: ["Nodo", "Etiqueta", "Vecinos"],
};

/** O(V*E) Table rung: one row per node with its label and the nodes it is joined to. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const [idLabel, label, neighbors] = COLUMNS[ctx.lang];
  return {
    type: "table",
    id: asString(props["id"], ""),
    columns: [
      { key: "id", label: idLabel },
      { key: "label", label },
      { key: "neighbors", label: neighbors },
    ],
    rows: recordsOf(props["nodes"]).map((n) => {
      const id = asString(n["id"], "");
      return {
        id,
        label: asString(n["label"], id),
        neighbors: neighborIdsOf(props, id).join(", "),
      };
    }),
  };
}
