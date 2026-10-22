import { asString, type Props } from "../../props/read.js";
import { isWithheld } from "../../reveal.js";
import { h, type VNode } from "../../vdom/index.js";
import { itemsOf } from "../callouts/items.js";
import { color, type Tone } from "../shared/tones.js";
import { styleOf } from "./style.js";
import type { RenderCtx } from "../types.js";
import { anchorOf, arcNode, type Anchor } from "./arcs.js";
import { spanRects, type Rect } from "./geometry.js";
import { linksOf, spansOf, targetOf, type Span } from "./spans.js";
import { roleTags } from "./tag-nodes.js";

/** O(1) a dotted run along the gap under the span's first line to the frame edge, where a callout leader lands. */
function calloutRun(first: Rect, tone: string, width: number): VNode[] {
  const y = first.y + first.h + 0.5;
  const from = first.x + first.w;
  return [
    h("rect", { x: width - 0.5, y, width: 0, height: 0, fill: "none" }),
    h("line", {
      x1: from,
      y1: y,
      x2: width - 0.5,
      y2: y,
      stroke: tone,
      "stroke-opacity": 0.55,
      "stroke-width": 1,
      "stroke-dasharray": "1.5 2.5",
    }),
  ];
}

function spanNode(
  span: Span,
  rects: readonly Rect[],
  style: { tone: Tone; dash: string | undefined },
  run: VNode[],
): VNode {
  const tone = color(style.tone);
  const marks = rects.flatMap((r) => [
    h("rect", { x: r.x, y: r.y, width: r.w, height: r.h, rx: 3, fill: tone, "fill-opacity": 0.14 }),
    h("line", {
      x1: r.x,
      y1: r.y + r.h - 0.75,
      x2: r.x + r.w,
      y2: r.y + r.h - 0.75,
      stroke: tone,
      "stroke-width": 1.5,
      "stroke-dasharray": style.dash,
    }),
  ]);
  const title = h("title", {}, [span.role === "" ? span.id : `${span.id}: ${span.role}`]);
  return h("g", { "data-key": span.id, "data-role": span.role }, [title, ...run, ...marks]);
}

/** O(primitives x callouts) Ids of this primitive's spans a shown callout points at. */
function calledSpans(id: string, ctx: RenderCtx): Set<string> {
  const shown = ctx.primitives.filter(
    (p) => p["type"] === "callouts" && !isWithheld(p, ctx.revealed),
  );
  return new Set(
    shown.flatMap((p) =>
      itemsOf(p)
        .filter((it) => it.owner === id)
        .map((it) => it.piece),
    ),
  );
}

/**
 * O(n log t + m) highlights of the visible spans over the text-frame, their role tags in the right gutter, a run to the
 * edge for spans a callout names (its leader then never crosses the text), and labelled arcs for the links.
 */
export function renderAnnotatedText(props: Props, ctx: RenderCtx): VNode[] {
  const target = targetOf(props, ctx);
  const id = asString(props["id"], "annotated-text");
  const visible = spansOf(props, target.text).filter((s) => !s.hidden);
  const roles = [...new Set(visible.map((s) => s.role))].sort();
  const rects = new Map(
    visible.map(
      (s) => [s.id, spanRects(s, target, ctx.width - target.gutter, ctx.height)] as const,
    ),
  );
  const called = calledSpans(id, ctx);
  const anchors = new Map<string, Anchor>();
  const spanNodes = visible.map((s) => {
    const list = rects.get(s.id) ?? [];
    const first = list[0];
    if (first) anchors.set(s.id, anchorOf(first));
    const style = styleOf(s, roles);
    const run = first && called.has(s.id) ? calloutRun(first, color(style.tone), ctx.width) : [];
    return spanNode(s, list, style, run);
  });
  const tags = roleTags(props, { visible, rects, roles }, ctx, target.gutter);
  const arcs = linksOf(props).flatMap((link, i) => {
    const a = anchors.get(link.from);
    const b = anchors.get(link.to);
    return a && b ? [arcNode(link, i, [a, b], ctx.width)] : [];
  });
  return [
    h("g", { "data-key": id, "data-primitive": "annotated-text", "data-id": id }, [
      ...spanNodes,
      ...tags,
      ...arcs,
    ]),
  ];
}
