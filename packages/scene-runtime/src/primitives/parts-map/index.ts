import { structureCtx } from "../callouts/column.js";
import { message } from "../../a11y/template.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { recordsOf } from "../shared/records.js";
import type { Derived, PrimitiveDef, RenderCtx } from "../types.js";
import { drawPartsMap } from "./draw.js";
import { parsePartsMap } from "./model.js";

/** Space kept around the drawing; labels stay inside it. */
const MARGIN = 12;

/** O(P*V + (P+F)^2) The parts in their real arrangement with the flows between them; RenderError when it cannot be drawn. */
export function renderPartsMap(props: Props, ctx: RenderCtx): VNode[] {
  const id = asString(props["id"], "");
  const region = { x: MARGIN, y: MARGIN, w: ctx.width - 2 * MARGIN, h: ctx.height - 2 * MARGIN };
  const body = drawPartsMap(parsePartsMap(props, region), {
    bounds: region,
    motion: !ctx.reducedMotion,
  });
  return [h("g", { "data-key": id, "data-primitive": "parts-map", "data-id": id }, body)];
}

/** O(1) `parts`: how many parts the map has. Never throws. */
export const derivePartsMap = (props: Props): Derived => ({
  parts: recordsOf(props["regions"]).length,
});

/** O(P+F) The contract's sentence over the part and flow counts. Never throws. */
export const describePartsMap = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message(
    "describe.parts-map",
    { regions: recordsOf(props["regions"]), flows: recordsOf(props["flows"]), derived },
    ctx.locale,
  );

/** Phase 2: a structure that is its own frame. */
export const partsMap: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderPartsMap(props, structureCtx(props, ctx)),
  derive: derivePartsMap,
  describe: describePartsMap,
};
