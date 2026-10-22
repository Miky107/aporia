import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

/** O(P*F) Table rung: one row per part with the parts its flows reach, by label. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const regions = recordsOf(props["regions"]);
  const labelOf = new Map(
    regions.map(
      (r) => [asString(r["id"], ""), asString(r["label"], asString(r["id"], ""))] as const,
    ),
  );
  const flows = recordsOf(props["flows"]);
  return {
    type: "table",
    id: asString(props["id"], ""),
    columns: [
      { key: "part", label: templateOf(ctx.locale, "column.part") },
      { key: "to", label: templateOf(ctx.locale, "column.flowsTo") },
    ],
    rows: regions.map((r) => {
      const id = asString(r["id"], "");
      const targets = flows
        .filter((f) => f["from"] === id)
        .map((f) => labelOf.get(asString(f["to"], "")) ?? "");
      return { id, part: labelOf.get(id) ?? id, to: targets.join(", ") };
    }),
  };
}
