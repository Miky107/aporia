import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { messagesOf } from "../../i18n/messages.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(V+E) The contract's sentence over the node and edge counts, the selection (or "none") and the degree. Never throws. */
export function describeGraphNodes(props: Props, derived: Derived, ctx: RenderCtx): string {
  const selected = asString(props["selected"], "");
  return fillDescribe(
    PRIMITIVES["graph-nodes"].a11y.describe,
    {
      nodes: recordsOf(props["nodes"]),
      edges: recordsOf(props["edges"]),
      selected: selected === "" ? messagesOf(ctx.lang).none : selected,
      derived,
    },
    ctx.lang,
  );
}
