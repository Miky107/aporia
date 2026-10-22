import { FONTS } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { color, type Tone } from "../shared/tones.js";
import { widthOf } from "../text-frame/advance.js";
import { lineTop, PAD } from "../text-frame/layout.js";
import type { RenderCtx } from "../types.js";
import type { Rect } from "./geometry.js";
import { styleOf } from "./style.js";
import type { Span } from "./spans.js";
import { TAG_GAP, TAG_MEASURE, TAG_SEP, TAG_SIZE, taggedSpans } from "./tags.js";

/** Baseline of a tag: on the baseline of the 14px line it labels. */
const TAG_BASELINE = 15;

interface Part {
  readonly role: string;
  readonly tone: Tone;
}

const measure = (s: string): number => widthOf(s, 0, s.length, TAG_MEASURE);

/** O(len) the role shortened with an ellipsis until it fits `room` pixels. */
function fitted(role: string, room: number): string {
  if (measure(role) <= room) return role;
  let n = role.length - 1;
  while (n > 0 && widthOf(role, 0, n, TAG_MEASURE) + TAG_MEASURE * 0.6 > room) n -= 1;
  return n > 0 ? `${role.slice(0, n).trimEnd()}…` : "";
}

/** O(parts) the roles of one line that fit `room`, the first shortened if it alone is too long; the rest stay in titles. */
function fitLine(parts: readonly Part[], room: number): Part[] {
  const out: Part[] = [];
  let used = 0;
  for (const part of parts) {
    const extra = (out.length > 0 ? measure(TAG_SEP) : 0) + measure(part.role);
    if (used + extra <= room) {
      out.push(part);
      used += extra;
    } else if (out.length === 0) {
      const role = fitted(part.role, room);
      if (role !== "") out.push({ role, tone: part.tone });
      break;
    } else break;
  }
  return out;
}

/** O(spans) Distinct tagged roles per line, keyed by the first line of each span, in reading order. */
function partsByLine(
  props: Props,
  spans: SpanSet,
  primitives: readonly Props[],
): Map<number, Part[]> {
  const tagged = taggedSpans(props, primitives);
  const lines = new Map<number, Part[]>();
  for (const span of spans.visible) {
    const role = tagged.get(span.id);
    const line = spans.rects.get(span.id)?.[0]?.line;
    if (role === undefined || line === undefined) continue;
    const parts = lines.get(line) ?? [];
    if (!parts.some((p) => p.role === role))
      parts.push({ role, tone: styleOf(span, spans.roles).tone });
    lines.set(line, parts);
  }
  return lines;
}

interface SpanSet {
  readonly visible: readonly Span[];
  readonly rects: ReadonlyMap<string, readonly Rect[]>;
  readonly roles: readonly string[];
}

/**
 * O(spans) One tag per line that starts a tagged span, right-aligned in the gutter: the distinct roles of that line,
 * each in its span's tone, joined by a middle dot; roles that do not fit stay in the highlight's title.
 */
export function roleTags(props: Props, spans: SpanSet, ctx: RenderCtx, gutter: number): VNode[] {
  const room = Math.max(gutter - TAG_GAP + 1, 0);
  const out: VNode[] = [];
  for (const [line, parts] of partsByLine(props, spans, ctx.primitives)) {
    const shown = fitLine(parts, room);
    if (shown.length === 0) continue;
    const children = shown.flatMap((p, i) => [
      ...(i > 0 ? [h("tspan", { fill: color("muted") }, [TAG_SEP])] : []),
      h("tspan", { fill: color(p.tone) }, [p.role]),
    ]);
    out.push(
      h(
        "text",
        {
          x: ctx.width - PAD,
          y: lineTop(line) + TAG_BASELINE,
          "text-anchor": "end",
          "font-family": FONTS.ui,
          "font-size": TAG_SIZE,
          "font-weight": 600,
          "xml:space": "preserve",
          "data-key": `tag:l${String(line)}`,
        },
        children,
      ),
    );
  }
  return out;
}
