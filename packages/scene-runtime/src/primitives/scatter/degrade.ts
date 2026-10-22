import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { pairsOf } from "./rows.js";

/** O(n) rung `table`: one row per well-formed point, with columns x and y. Malformed pairs are dropped, as the renderer drops them. */
export function tableFallback(props: Props, ctx?: RenderCtx): Props {
  return {
    type: "table",
    id: asString(props["id"], "scatter"),
    columns: [
      { key: "x", label: "x" },
      { key: "y", label: "y" },
    ],
    rows: pairsOf(props, ctx).map(([x, y]) => ({ x, y })),
  };
}
