import type { Box } from "../primitives/shared/boxes.js";
import type { VNode } from "../vdom/index.js";

/** A painted run of text with its estimated box in canvas coordinates. */
export interface TextBox extends Box {
  readonly text: string;
}

/** Average advance of a glyph as a fraction of the font size; deliberately generous so the checks err on overlap. */
const ADVANCE = 0.56;
const ASCENT = 0.78;
const DESCENT = 0.22;
const DEFAULT_SIZE = 12;
const TRANSLATE = /^\s*translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)\s*$/;

export interface Offset {
  readonly dx: number;
  readonly dy: number;
}

const num = (value: unknown): number | undefined => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** O(1) The offset a group's transform adds, or undefined when it is anything but a translation (rotated axis titles). */
export function offsetOf(node: VNode, at: Offset): Offset | undefined {
  const t = node.attrs["transform"];
  if (t === undefined) return at;
  const m = TRANSLATE.exec(String(t));
  if (!m) return undefined;
  return { dx: at.dx + Number(m[1]), dy: at.dy + Number(m[2] ?? 0) };
}

const contentOf = (node: VNode): string =>
  node.children.map((c) => (typeof c === "string" ? c : contentOf(c))).join("");

const hidden = (node: VNode): boolean =>
  node.attrs["opacity"] === 0 ||
  node.attrs["visibility"] === "hidden" ||
  node.attrs["display"] === "none";

/** O(1) The box of one text node from its anchor, font size and length. */
function boxOf(node: VNode, at: Offset): TextBox | undefined {
  const x = num(node.attrs["x"]);
  const y = num(node.attrs["y"]);
  const text = contentOf(node).trim();
  if (x === undefined || y === undefined || text === "") return undefined;
  const size = num(node.attrs["font-size"]) ?? DEFAULT_SIZE;
  // A run drawn with textLength (measured prose) occupies exactly that width.
  const w = num(node.attrs["textLength"]) ?? text.length * size * ADVANCE;
  const anchor = node.attrs["text-anchor"];
  const left = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return { text, x: left + at.dx, y: y - size * ASCENT + at.dy, w, h: size * (ASCENT + DESCENT) };
}

/** O(nodes) Every visible text run of a tree with its estimated box; text under a rotation or scale is skipped. */
export function textBoxes(node: VNode, at: Offset = { dx: 0, dy: 0 }): TextBox[] {
  if (hidden(node)) return [];
  const here = offsetOf(node, at);
  if (here === undefined) return [];
  if (node.tag === "text") {
    const box = boxOf(node, here);
    return box ? [box] : [];
  }
  return node.children.flatMap((c) => (typeof c === "string" ? [] : textBoxes(c, here)));
}

/** O(1) The area two boxes share. */
export const sharedArea = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
