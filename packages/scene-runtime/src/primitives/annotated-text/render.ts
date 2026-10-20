import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { color } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { anchorOf, arcNode, type Anchor } from "./arcs.js";
import { spanRects, type Rect } from "./geometry.js";
import { linksOf, spansOf, targetOf, type Span } from "./spans.js";

/** Role -> style cycle; dash patterns carry the role without relying on colour. */
const STYLES = [
  { tone: "accent", dash: undefined },
  { tone: "tension", dash: "5 2" },
  { tone: "ink", dash: "1.5 2" },
] as const;

const styleOf = (roles: readonly string[], role: string): (typeof STYLES)[number] =>
  STYLES[Math.max(roles.indexOf(role), 0) % STYLES.length] ?? STYLES[0];

function spanNode(span: Span, rects: readonly Rect[], roles: readonly string[]): VNode {
  const style = styleOf(roles, span.role);
  const tone = color(style.tone);
  const marks = rects.flatMap((r) => [
    h("rect", { x: r.x, y: r.y, width: r.w, height: r.h, rx: 3, fill: tone, "fill-opacity": 0.16 }),
    h("line", { x1: r.x, y1: r.y + r.h - 2, x2: r.x + r.w, y2: r.y + r.h - 2, stroke: tone, "stroke-width": 2, "stroke-dasharray": style.dash }),
  ]);
  return h("g", { "data-key": span.id, "data-role": span.role }, [h("title", {}, [span.role === "" ? span.id : `${span.id}: ${span.role}`]), ...marks]);
}

/** O(n log t + m) highlights of the visible spans over the text-frame, plus labelled arcs for the links between them. */
export function renderAnnotatedText(props: Props, ctx: RenderCtx): VNode[] {
  const { text, layout } = targetOf(props, ctx);
  const visible = spansOf(props, text).filter((s) => !s.hidden);
  const roles = [...new Set(visible.map((s) => s.role))].sort();
  const rects = new Map(visible.map((s) => [s.id, spanRects(s, layout, ctx.width, ctx.height)] as const));
  const anchors = new Map<string, Anchor>();
  for (const [id, list] of rects) {
    const first = list[0];
    if (first) anchors.set(id, anchorOf(first));
  }
  const spanNodes = visible.map((s) => spanNode(s, rects.get(s.id) ?? [], roles));
  const arcs = linksOf(props).flatMap((link, i) => {
    const a = anchors.get(link.from);
    const b = anchors.get(link.to);
    return a && b ? [arcNode(link, i, [a, b], ctx.width)] : [];
  });
  const id = asString(props["id"], "annotated-text");
  return [h("g", { "data-key": id, "data-primitive": "annotated-text", "data-id": id }, [...spanNodes, ...arcs])];
}
