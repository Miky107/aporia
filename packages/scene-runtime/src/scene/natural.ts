import type { Natural } from "../layout/content.js";
import { structureCtx } from "../primitives/callouts/column.js";
import { layoutTable, HEADER, PAD } from "../primitives/table/layout.js";
import { tableCtx } from "../primitives/table/geometry.js";
import { contentHeight } from "../primitives/text-frame/layout.js";
import { frameText } from "../primitives/text-frame/frame.js";
import { placeCode } from "../primitives/code/place.js";
import { PAD as CODE_PAD } from "../primitives/code/layout.js";
import type { RenderCtx } from "../primitives/types.js";
import { asString, type Props } from "../props/read.js";
import type { LayoutSpec } from "../spec-extensions.js";

/** A height no measured content reaches, so a measure sees its whole content. */
const UNBOUNDED = 10_000;

/** Primitives drawn over another one: they take no height of their own. */
const OVERLAYS: ReadonlySet<unknown> = new Set([
  "annotated-text",
  "highlight",
  "callouts",
  "label-readout",
  "prediction-overlay",
  "sketch-layer",
]);

/** O(rows * columns) or O(text) The height one primitive's content needs at `width`; undefined when it fills any height. */
function heightOf(p: Props, ctx: RenderCtx): number | undefined {
  if (p["type"] === "text-frame") return contentHeight(frameText(p, structureCtx(p, ctx)).layout);
  if (p["type"] === "code") {
    const { source, layout } = placeCode(p, ctx);
    return layout.top + source.lines.length * layout.lineH + CODE_PAD;
  }
  if (p["type"] !== "table") return undefined;
  const inner = tableCtx(p, ctx);
  const layout = layoutTable(p, { width: inner.width, height: UNBOUNDED, locale: inner.locale });
  return HEADER + 2 * PAD + layout.heights.reduce((a, b) => a + b, 0);
}

/**
 * O(region primitives x their measure) What each region's content needs at a width: the tallest of its texts and tables,
 * overlays aside; undefined when the region holds something that fills any height (a plot, a map) or nothing measured.
 */
export function naturalOf(
  layout: LayoutSpec | undefined,
  props: readonly Props[],
  base: RenderCtx,
): Natural {
  const byId = new Map(props.map((p) => [asString(p["id"], ""), p] as const));
  const listed = new Map((layout?.regions ?? []).map((r) => [r.id, r.primitives] as const));
  return (region, width) => {
    const ctx = { ...base, width, height: UNBOUNDED };
    const shown = (listed.get(region) ?? [])
      .map((id) => byId.get(id))
      .filter((p): p is Props => p !== undefined && !OVERLAYS.has(p["type"]));
    const needs = shown.map((p) => heightOf(p, ctx));
    if (needs.length === 0 || needs.some((n) => n === undefined)) return undefined;
    return Math.ceil(Math.max(...(needs as number[])));
  };
}
