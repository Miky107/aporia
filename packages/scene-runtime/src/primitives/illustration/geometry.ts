import { asString, isFiniteNumber, type Props } from "../../props/read.js";
import type { AttrInput } from "../../vdom/index.js";
import type { Pt } from "../assembly/geometry.js";
import type { Part } from "./parts.js";

/** Reads a number prop that may be an expression, at one set of params; `fallback` when the prop is absent. */
export type Reader = (value: unknown, fallback: number) => number;

const DEFAULT_TEXT_SIZE = 14;
/** Glyph advance as a share of the font size, to estimate a text part's extent. */
const ADVANCE = 0.55;
/** Arguments each path command takes per segment. */
const ARITY: Readonly<Record<string, number>> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};
const PATH_TOKEN = /[MLHVCSQTAZmlhvcsqtaz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

/** O(points) Vertices of a polygon or polyline; malformed pairs are skipped. */
export function pointsOf(part: Part): Pt[] {
  const value = part.props["points"];
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((pair) => {
    const [x, y] = Array.isArray(pair) ? (pair as unknown[]) : [];
    return isFiniteNumber(x) && isFiniteNumber(y) ? [{ x, y }] : [];
  });
}

/** O(1) The end point of one path segment from its arguments, absolute or relative to the current point. */
function segmentEnd(cmd: string, args: readonly number[], at: Pt): Pt {
  const rel = cmd === cmd.toLowerCase();
  const lower = cmd.toLowerCase();
  if (lower === "h") return { x: (rel ? at.x : 0) + (args[0] ?? 0), y: at.y };
  if (lower === "v") return { x: at.x, y: (rel ? at.y : 0) + (args[0] ?? 0) };
  const x = args[args.length - 2] ?? 0;
  const y = args[args.length - 1] ?? 0;
  return rel ? { x: at.x + x, y: at.y + y } : { x, y };
}

/** O(d) The end points of every segment of path data: enough to bound and centre a part, not to trace its curves. */
export function pathPoints(d: string): Pt[] {
  const out: Pt[] = [];
  let at: Pt = { x: 0, y: 0 };
  let start = at;
  let cmd = "M";
  let args: number[] = [];
  for (const [token] of d.matchAll(PATH_TOKEN)) {
    if (Object.hasOwn(ARITY, token.toLowerCase())) {
      cmd = token;
      args = [];
      if (cmd.toLowerCase() === "z") at = start;
      continue;
    }
    args.push(Number(token));
    if (args.length < (ARITY[cmd.toLowerCase()] ?? 2)) continue;
    at = segmentEnd(cmd, args, at);
    if (cmd.toLowerCase() === "m") start = at;
    out.push(at);
    args = [];
  }
  return out;
}

/** O(1) Corners of the box a text part takes, from its anchor, size and length. */
function textCorners(p: Props, read: Reader): Pt[] {
  const size = read(p["size"], DEFAULT_TEXT_SIZE);
  const w = asString(p["text"], "").length * size * ADVANCE;
  const x = read(p["x"], 0);
  const y = read(p["y"], 0);
  const left = p["anchor"] === "middle" ? x - w / 2 : p["anchor"] === "end" ? x - w : x;
  return [
    { x: left, y: y - size },
    { x: left + w, y: y + size * 0.25 },
  ];
}

/** O(1) Corners of a box given by its centre and radii. */
const ovalCorners = (cx: number, cy: number, rx: number, ry: number): Pt[] => [
  { x: cx - rx, y: cy - ry },
  { x: cx + rx, y: cy + ry },
];

/** O(size of the part) Points that bound a leaf part in its own coordinates (groups have none of their own). */
export function shapePoints(part: Part, read: Reader): Pt[] {
  const p = part.props;
  switch (part.el) {
    case "rect": {
      const x = read(p["x"], 0);
      const y = read(p["y"], 0);
      return [
        { x, y },
        { x: x + read(p["width"], 0), y: y + read(p["height"], 0) },
      ];
    }
    case "circle":
      return ovalCorners(read(p["cx"], 0), read(p["cy"], 0), read(p["r"], 0), read(p["r"], 0));
    case "ellipse":
      return ovalCorners(read(p["cx"], 0), read(p["cy"], 0), read(p["rx"], 0), read(p["ry"], 0));
    case "line":
      return [
        { x: read(p["x1"], 0), y: read(p["y1"], 0) },
        { x: read(p["x2"], 0), y: read(p["y2"], 0) },
      ];
    case "path":
      return pathPoints(asString(p["d"], ""));
    case "text":
      return textCorners(p, read);
    case "group":
      return [];
    default:
      return pointsOf(part);
  }
}

const pointList = (pts: readonly Pt[]): string =>
  pts.map((q) => `${String(q.x)},${String(q.y)}`).join(" ");

/** O(1) Named geometry attributes, each read at the params (absent ones stay absent). */
const attrsOf = (p: Props, read: Reader, names: readonly string[]): AttrInput =>
  Object.fromEntries(names.map((n) => [n, p[n] === undefined ? undefined : read(p[n], 0)]));

/** O(size of the part) The SVG geometry attributes of a leaf part (text content is added by the renderer). */
export function shapeAttrs(part: Part, read: Reader): AttrInput {
  const p = part.props;
  switch (part.el) {
    case "path":
      return { d: asString(p["d"], "") };
    case "rect":
      return attrsOf(p, read, ["x", "y", "width", "height", "rx", "ry"]);
    case "circle":
      return attrsOf(p, read, ["cx", "cy", "r"]);
    case "ellipse":
      return attrsOf(p, read, ["cx", "cy", "rx", "ry"]);
    case "line":
      return attrsOf(p, read, ["x1", "y1", "x2", "y2"]);
    case "polygon":
    case "polyline":
      return { points: pointList(pointsOf(part)) };
    case "text":
      return {
        ...attrsOf(p, read, ["x", "y"]),
        "font-size": read(p["size"], DEFAULT_TEXT_SIZE),
        "text-anchor": asString(p["anchor"], "start"),
      };
    case "group":
      return {};
  }
}
