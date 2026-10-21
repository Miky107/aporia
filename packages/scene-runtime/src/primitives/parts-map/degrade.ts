import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

const COLUMNS: Readonly<Record<Lang, readonly [string, string]>> = {
  en: ["Part", "Flows to"],
  es: ["Parte", "Fluye hacia"],
};

/** O(P*F) Table rung: one row per part with the parts its flows reach, by label. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const [part, to] = COLUMNS[ctx.lang];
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
      { key: "part", label: part },
      { key: "to", label: to },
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
