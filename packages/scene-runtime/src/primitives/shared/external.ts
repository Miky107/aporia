import { h, type VNode } from "../../vdom/index.js";
import { asString, type Props } from "../../props/read.js";
import { rightGutter } from "../callouts/items.js";
import type { RenderCtx } from "../types.js";

/**
 * O(1) The box another engine fills (`space3d`, `sandbox`): a group named by the primitive's id around an invisible
 * rect of its layout box, less the column kept for callouts pointing into it. The SVG runtime draws nothing else; the
 * host overlays the engine on `RenderResult.externals`.
 */
export function externalPlaceholder(type: string, props: Props, ctx: RenderCtx): VNode[] {
  const id = asString(props["id"], "");
  const box = h("rect", {
    x: 0,
    y: 0,
    width: ctx.width - rightGutter(id, ctx),
    height: ctx.height,
    fill: "none",
    stroke: "none",
    "pointer-events": "none",
  });
  return [h("g", { "data-external": id, "data-primitive": type, "data-id": id }, [box])];
}
