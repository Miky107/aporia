import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { flattenObjects } from "../space3d/degrade.js";

/** O(parts) Table rung: one row per named part, in drawing order (groups before their children). */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const named = flattenObjects(props["parts"]).filter((p) => asString(p["label"], "") !== "");
  return {
    type: "table",
    id: asString(props["id"], ""),
    columns: [
      { key: "n", label: templateOf(ctx.locale, "column.number") },
      { key: "part", label: templateOf(ctx.locale, "column.part") },
    ],
    rows: named.map((p, i) => ({
      id: asString(p["id"], ""),
      n: String(i + 1),
      part: asString(p["label"], ""),
    })),
  };
}
