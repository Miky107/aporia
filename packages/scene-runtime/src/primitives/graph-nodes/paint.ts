import { h, type VNode } from "../../vdom/index.js";
import type { Box } from "../shared/boxes.js";
import { uiText } from "../shared/text.js";
import { ACCENT_SOFT, color, SURFACE, TEXT_MUTED, type Tone } from "../shared/tones.js";
import { edgeName, type GEdge, type NodeInput } from "./graph.js";
import { LINE_H, SUB_LINE_H, TEXT_PAD_Y, type Sized } from "./measure.js";
import type { Route } from "./route.js";

export type Focus = "selected" | "neighbor" | "plain" | "pending";

/** Opacity of a node or edge whose stage has not come yet: quieter, still readable (its label keeps full ink). */
export const PENDING_OPACITY = 0.55;

const INK = color("ink");
const ACCENT = color("accent");
/** Share of a tinted node's fill taken by its tone: a wash that keeps the label at full contrast. */
const TINT = 0.14;
const DASH = "5 4";
/** Width of the invisible stroke that makes a thin edge easy to tap. */
const HIT_W = 12;

interface Frame {
  readonly stroke: string;
  readonly width: number;
  readonly fill: string;
}

function frameOf(node: NodeInput, focus: Focus): Frame {
  if (focus === "selected") return { stroke: ACCENT, width: 2.5, fill: ACCENT_SOFT };
  if (focus === "neighbor") return { stroke: ACCENT, width: 1.5, fill: SURFACE };
  return { stroke: color(node.tone), width: focus === "pending" ? 1 : 1.25, fill: SURFACE };
}

/** Tones that tint the fill as well as the outline; ink and muted keep the plain surface. */
const TINTED: ReadonlySet<Tone> = new Set<Tone>(["accent", "tension"]);

/** O(1) A wash of the node's tone over its surface, for an accent or tension node that is not the selection. */
function tintOf(node: NodeInput, box: Box, focus: Focus): VNode[] {
  if (!TINTED.has(node.tone) || focus === "selected") return [];
  const { x, y, w: width, h: height } = box;
  const wash = { x, y, width, height, rx: 4, fill: color(node.tone), "fill-opacity": TINT };
  return [h("rect", { ...wash, stroke: "none", "pointer-events": "none" })];
}

/** O(L) The label lines, then the quieter subtitle lines, centred in their box; a pending stage's in muted ink. */
function textOf(box: Box, size: Sized, focus: Focus): VNode[] {
  const sub = size.sub ?? [];
  const block = size.lines.length * LINE_H + sub.length * SUB_LINE_H;
  const top = box.y + Math.max((box.h - block) / 2, TEXT_PAD_Y);
  const ink = focus === "pending" ? { fill: TEXT_MUTED } : {};
  const weight = focus === "selected" ? { "font-weight": 600 } : {};
  const cx = box.x + box.w / 2;
  const title = size.lines.map((line, i) =>
    uiText({ x: cx, y: top + i * LINE_H + 12, "text-anchor": "middle", ...ink, ...weight }, line),
  );
  const below = top + size.lines.length * LINE_H;
  const subtitle = sub.map((line, i) =>
    uiText(
      {
        x: cx,
        y: below + i * SUB_LINE_H + 10,
        "text-anchor": "middle",
        "font-size": 10.5,
        fill: TEXT_MUTED,
      },
      line,
    ),
  );
  return [...title, ...subtitle];
}

/** O(1) The outer outline of an accepting state. */
const ringOf = (box: Box, stroke: string): VNode =>
  h("rect", {
    x: box.x - 3,
    y: box.y - 3,
    width: box.w + 6,
    height: box.h + 6,
    rx: 6,
    fill: "none",
    stroke,
    "stroke-width": 1,
  });

/** O(L) One node: a rounded box (double for accepting states), its tint and text, keyed and marked with its focus. */
export function nodeNode(node: NodeInput, box: Box, size: Sized, focus: Focus): VNode {
  const style = frameOf(node, focus);
  const body = h("rect", {
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    rx: 4,
    fill: style.fill,
    stroke: style.stroke,
    "stroke-width": style.width,
    ...(focus === "pending" ? { "stroke-opacity": PENDING_OPACITY } : {}),
  });
  return h("g", { "data-key": `node:${node.id}`, "data-state": focus }, [
    ...(node.ring ? [ringOf(box, style.stroke)] : []),
    body,
    ...tintOf(node, box, focus),
    ...textOf(box, size, focus),
  ]);
}

/** Seconds a token takes to run along the edge of the current stage. */
const FLOW_SECONDS = 1.6;
const FLOW_R = 3.5;

/** O(1) A token running along the edge of the current stage, the flow of a step-through; none under reduced motion. */
function flowToken(r: Route, focus: Focus, motion: boolean): VNode[] {
  if (!motion || focus !== "selected" || r.head === "") return [];
  const motionNode = h("animateMotion", {
    dur: `${String(FLOW_SECONDS)}s`,
    repeatCount: "indefinite",
    path: r.d,
  });
  return [h("circle", { r: FLOW_R, fill: ACCENT, "data-flow": "token" }, [motionNode])];
}

/** O(1) Paint of an edge: the accent when it is the selection's, else its own tone, else ink. */
export const edgeStroke = (edge: GEdge | undefined, focus: Focus): string =>
  focus === "selected" ? ACCENT : edge?.tone ? color(edge.tone) : INK;

/** O(1) One edge: an invisible wide stroke to tap, its path (dashed when asked), and an arrowhead when directed. */
export function edgeNode(r: Route, edge: GEdge | undefined, focus: Focus, motion = false): VNode {
  const stroke = edgeStroke(edge, focus);
  const width = focus === "selected" ? 1.75 : 1.25;
  const dim = focus === "pending" ? { opacity: PENDING_OPACITY } : {};
  const dash = edge?.dashed ? { "stroke-dasharray": DASH } : {};
  const head =
    r.head === "" ? [] : [h("path", { d: r.head, fill: "none", stroke, "stroke-width": width })];
  const name = edge ? edgeName(edge) : `${r.from}-${r.to}`;
  return h(
    "g",
    { "data-key": `edge:${r.from}>${r.to}`, "data-edge": name, "data-state": focus, ...dim },
    [
      h("path", { d: r.d, fill: "none", stroke, "stroke-width": width, ...dash }),
      ...head,
      h("path", {
        d: r.d,
        fill: "none",
        stroke: "transparent",
        "stroke-width": HIT_W,
        "data-hit": "",
      }),
      ...flowToken(r, focus, motion),
    ],
  );
}
