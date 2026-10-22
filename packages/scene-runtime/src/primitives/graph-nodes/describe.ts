import { message } from "../../a11y/template.js";
import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(V+E) The contract's sentence over the node and edge counts, the selection (or "none") and the degree. Never throws. */
export function describeGraphNodes(props: Props, derived: Derived, ctx: RenderCtx): string {
  const selected = asString(props["selected"], "");
  return message(
    "describe.graph-nodes",
    {
      nodes: recordsOf(props["nodes"]),
      edges: recordsOf(props["edges"]),
      selected: selected === "" ? templateOf(ctx.locale, "word.none") : selected,
      derived,
    },
    ctx.locale,
  );
}
