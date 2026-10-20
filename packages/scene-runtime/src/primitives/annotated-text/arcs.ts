import { h, round, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color } from "../shared/tones.js";
import { PAD } from "../text-frame/layout.js";
import type { Rect } from "./geometry.js";
import type { Link } from "./spans.js";

const LABEL_CHAR = 6.3;
const TOP = 6;

/** Pixel anchor of a span: the top centre of its first rectangle. */
export interface Anchor {
  readonly x: number;
  readonly y: number;
}

export const anchorOf = (rect: Rect): Anchor => ({ x: rect.x + rect.w / 2, y: rect.y });

/** O(1) the control point of a quadratic arc above both anchors; always inside the frame, so the curve is too. */
function control(a: Anchor, b: Anchor): Anchor {
  const lift = Math.min(14 + Math.abs(a.x - b.x) * 0.3, 60);
  return { x: (a.x + b.x) / 2, y: Math.max(Math.min(a.y, b.y) - 2 * lift, TOP) };
}

const labelX = (x: number, label: string, width: number): number => {
  const half = (label.length * LABEL_CHAR) / 2;
  const room = width - 2 * PAD;
  return half * 2 >= room ? width / 2 : Math.min(Math.max(x, PAD + half), width - PAD - half);
};

/** O(1) an arc between two span anchors with its label at the curve midpoint. */
export function arcNode(link: Link, index: number, ends: readonly [Anchor, Anchor], width: number): VNode {
  const [a, b] = ends;
  const c = control(a, b);
  const mid = { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 };
  const label = link.label === "" ? [] : [monoText({ x: labelX(mid.x, link.label, width), y: Math.max(mid.y - 3, TOP), "text-anchor": "middle", fill: color("ink") }, link.label)];
  return h("g", { "data-key": `link:${link.from}>${link.to}#${String(index)}` }, [
    h("path", { d: `M${String(round(a.x))} ${String(round(a.y))}Q${String(round(c.x))} ${String(round(c.y))} ${String(round(b.x))} ${String(round(b.y))}`, fill: "none", stroke: color("ink"), "stroke-width": 1.25, "stroke-dasharray": "5 3" }),
    h("circle", { cx: b.x, cy: b.y, r: 2.5, fill: color("ink") }),
    ...label,
  ]);
}
