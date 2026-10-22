import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color, GRID_LINE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { FONT_SIZE, layoutText, lineVisible, tokenBox, type Token } from "./layout.js";
import { textOf } from "./source.js";

const tokenNode = (text: string, token: Token, ctx: RenderCtx): VNode => {
  const box = tokenBox(token, ctx.width, ctx.height);
  return h("g", { "data-key": `t${String(token.start)}` }, [
    monoText(
      {
        x: box.x,
        y: box.y + FONT_SIZE + 2,
        "font-size": FONT_SIZE,
        fill: color("ink"),
        "xml:space": "preserve",
      },
      text.slice(token.start, token.end),
    ),
  ]);
};

/** O(n) wrapped text in a box: one keyed text per visible token (key = start offset). */
export function renderTextFrame(props: Props, ctx: RenderCtx): VNode[] {
  const text = textOf(props, ctx);
  const layout = layoutText(text, ctx.width);
  const nodes = layout.tokens
    .filter((t) => lineVisible(t.line, ctx.height))
    .map((t) => tokenNode(text, t, ctx));
  const frame = h("rect", {
    x: 0.5,
    y: 0.5,
    width: Math.max(ctx.width - 1, 0),
    height: Math.max(ctx.height - 1, 0),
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
      [frame, ...nodes],
    ),
  ];
}
