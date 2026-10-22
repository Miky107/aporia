import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";
import { neighborIdsOf } from "./derive.js";

/** O(V*E) Table rung: one row per node with its label and the nodes it is joined to. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  return {
    type: "table",
    id: asString(props["id"], ""),
    columns: [
      { key: "id", label: templateOf(ctx.locale, "column.node") },
      { key: "label", label: templateOf(ctx.locale, "column.label") },
      { key: "neighbors", label: templateOf(ctx.locale, "column.neighbors") },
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
