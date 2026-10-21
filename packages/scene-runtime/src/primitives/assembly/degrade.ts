import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

const COLUMNS: Readonly<Record<Lang, readonly [string, string]>> = {
  en: ["#", "Part"],
  es: ["#", "Parte"],
};

/** O(P + C) Table rung: one row per piece by label, numbered in callout order first so it matches the drawing. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const [n, part] = COLUMNS[ctx.lang];
  const pieces = recordsOf(props["pieces"]).filter((p) => p["material"] !== "ghost");
  const called = recordsOf(props["callouts"]).map((c) => asString(c["target"], ""));
  const ordered = [...pieces].sort((a, b) => rank(called, a) - rank(called, b));
  return {
    type: "table",
    id: asString(props["id"], ""),
    columns: [
      { key: "n", label: n },
      { key: "part", label: part },
    ],
    rows: ordered.map((p, i) => {
      const id = asString(p["id"], "");
      return { id, n: String(i + 1), part: asString(p["label"], id) };
    }),
  };
}

function rank(called: readonly string[], piece: Props): number {
  const i = called.indexOf(asString(piece["id"], ""));
  return i < 0 ? called.length : i;
}
