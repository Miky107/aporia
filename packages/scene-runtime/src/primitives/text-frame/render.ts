import { FONTS } from "../../catalog/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, round, type VNode } from "../../vdom/index.js";
import { color, GRID_LINE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { frameText } from "./frame.js";
import { contentHeight, lineTop, lineVisible, TEXT_SIZE, type Row } from "./layout.js";

/** Baseline of a 14px line inside its 22px box. */
export const BASELINE = 16;

/** One line of prose stretched to its measured width, so spans drawn from the same measure sit on their words. */
const rowNode = (text: string, row: Row): VNode =>
  h(
    "text",
    {
      x: row.x,
      y: lineTop(row.line) + BASELINE,
      "font-family": FONTS.ui,
      "font-size": TEXT_SIZE,
      fill: color("ink"),
      "xml:space": "preserve",
      textLength: round(row.w),
      lengthAdjust: "spacing",
      "data-key": `l${String(row.line)}`,
    },
    [text.slice(row.start, row.end)],
  );

/** O(n) wrapped prose in a frame that hugs it: one text per visible line, keyed by line. */
export function renderTextFrame(props: Props, ctx: RenderCtx): VNode[] {
  const { text, layout } = frameText(props, ctx);
  const rows = layout.rows
    .filter((r) => lineVisible(r.line, ctx.height))
    .map((r) => rowNode(text, r));
  const frame = h("rect", {
    x: 0.5,
    y: 0.5,
    width: Math.max(ctx.width - 1, 0),
    height: Math.max(Math.min(contentHeight(layout), ctx.height) - 1, 0),
    rx: 6,
    fill: "none",
    stroke: GRID_LINE,
    "data-key": "frame",
  });
  return [
    h(
      "g",
      {
        "data-key": asString(props["id"], "text-frame"),
        "data-primitive": "text-frame",
        "data-id": asString(props["id"], ""),
        lang: asString(props["lang"], ctx.locale.tag),
      },
      [frame, ...rows],
    ),
  ];
}
