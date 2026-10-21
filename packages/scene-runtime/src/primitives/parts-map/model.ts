import {
  asBoolean,
  asNumber,
  asString,
  isFiniteNumber,
  oneOf,
  RenderError,
  type Props,
} from "../../props/read.js";
import { round } from "../../vdom/index.js";
import type { Tone } from "../shared/tones.js";
import { recordList } from "../graph-nodes/graph.js";

/** A point on the canvas. */
export interface Pt {
  readonly x: number;
  readonly y: number;
}

export type PartTone = Extract<Tone, "muted" | "accent" | "tension">;

/** One part as drawn: its outline on the canvas (sampled for an ellipse), the SVG geometry and where its label wants to sit. */
export interface Part {
  readonly id: string;
  readonly label: string;
  readonly tone: PartTone;
  readonly stage: number | undefined;
  readonly outline: readonly Pt[];
  /** `path` d for a polygon, or the ellipse it is. */
  readonly shape:
    | { readonly d: string }
    | { readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number };
  readonly anchor: Pt;
  readonly area: number;
}

export interface Flow {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly stage: number | undefined;
}

export interface PartsMap {
  readonly parts: readonly Part[];
  readonly flows: readonly Flow[];
  readonly step: number | undefined;
}

/** The box the parts are laid out in, in canvas pixels. */
export interface Fit {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const SPAN = 100;
const ELLIPSE_SAMPLES = 32;
const DEFAULT_ASPECT = 1.4;
const TONES: readonly PartTone[] = ["muted", "accent", "tension"];

/** O(1) The 100 x 100 box at the given aspect, as large as fits inside the region and centred in it. */
export function fitBox(region: Fit, aspect: number): Fit {
  const a = Math.min(Math.max(aspect, 0.5), 2.5);
  const w = Math.min(region.w, region.h * a);
  const h = w / a;
  return { x: region.x + (region.w - w) / 2, y: region.y + (region.h - h) / 2, w, h };
}

const clamp = (n: number): number => Math.min(Math.max(n, 0), SPAN);

/** O(1) A coordinate pair in 0..100, clamped; RenderError when it is not two finite numbers. */
function unitPair(value: unknown, what: string): readonly [number, number] {
  if (!Array.isArray(value) || value.length !== 2 || !(value as unknown[]).every(isFiniteNumber))
    throw new RenderError(`${what} must be [x, y]`);
  const [x, y] = value as [number, number];
  return [clamp(x), clamp(y)];
}

const toCanvas = (box: Fit, [x, y]: readonly [number, number]): Pt => ({
  x: box.x + (x / SPAN) * box.w,
  y: box.y + (y / SPAN) * box.h,
});

const fmt = (p: Pt): string => `${String(round(p.x))} ${String(round(p.y))}`;

/** O(n) A closed polygon path, or a closed Catmull-Rom curve through the vertices when `smooth`. */
export function outlinePath(pts: readonly Pt[], smooth: boolean): string {
  const at = (i: number): Pt => pts[(i + pts.length) % pts.length] ?? { x: 0, y: 0 };
  if (!smooth) return `M${pts.map(fmt).join("L")}Z`;
  const segments = pts.map((p, i) => {
    const [prev, next, after] = [at(i - 1), at(i + 1), at(i + 2)];
    const c1 = { x: p.x + (next.x - prev.x) / 6, y: p.y + (next.y - prev.y) / 6 };
    const c2 = { x: next.x - (after.x - p.x) / 6, y: next.y - (after.y - p.y) / 6 };
    return `C${fmt(c1)} ${fmt(c2)} ${fmt(next)}`;
  });
  return `M${fmt(at(0))}${segments.join("")}Z`;
}

/** O(n) Signed shoelace area and centroid; the vertex mean when the polygon is degenerate. */
function centroidOf(pts: readonly Pt[]): { readonly at: Pt; readonly area: number } {
  let a = 0;
  let cx = 0;
  let cy = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length] ?? p;
    const cross = p.x * q.y - q.x * p.y;
    a += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  });
  if (Math.abs(a) < 1e-9) {
    const n = Math.max(pts.length, 1);
    return {
      at: { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n },
      area: 0,
    };
  }
  return { at: { x: cx / (3 * a), y: cy / (3 * a) }, area: Math.abs(a / 2) };
}

/** O(n) Even-odd point-in-polygon test. */
export function insidePolygon(p: Pt, pts: readonly Pt[]): boolean {
  let inside = false;
  pts.forEach((a, i) => {
    const b = pts[(i + pts.length - 1) % pts.length] ?? a;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  });
  return inside;
}

/** O(n) Where a part's label sits: its centroid, or (for a concave outline whose centroid falls outside) its vertex mean. */
function anchorOf(pts: readonly Pt[], centroid: Pt): Pt {
  if (insidePolygon(centroid, pts)) return centroid;
  const n = Math.max(pts.length, 1);
  return { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n };
}

function polygonPart(raw: Props, box: Fit): Pick<Part, "outline" | "shape" | "anchor" | "area"> {
  const id = asString(raw["id"], "");
  const points = Array.isArray(raw["points"]) ? (raw["points"] as unknown[]) : [];
  if (points.length < 3) throw new RenderError(`part ${id} needs at least three points`);
  const outline = points.map((p, i) => toCanvas(box, unitPair(p, `part ${id} point ${String(i)}`)));
  const { at, area } = centroidOf(outline);
  return {
    outline,
    shape: { d: outlinePath(outline, asBoolean(raw["smooth"], false)) },
    anchor: anchorOf(outline, at),
    area,
  };
}

function ellipsePart(raw: Props, box: Fit): Pick<Part, "outline" | "shape" | "anchor" | "area"> {
  const id = asString(raw["id"], "");
  const c = toCanvas(box, unitPair(raw["center"], `part ${id} center`));
  const [rxu, ryu] = unitPair(raw["radii"], `part ${id} radii`);
  const rx = (Math.min(rxu, SPAN / 2) / SPAN) * box.w;
  const ry = (Math.min(ryu, SPAN / 2) / SPAN) * box.h;
  if (rx <= 0 || ry <= 0) throw new RenderError(`part ${id} radii must be positive`);
  const outline = Array.from({ length: ELLIPSE_SAMPLES }, (_, k) => {
    const t = (2 * Math.PI * k) / ELLIPSE_SAMPLES;
    return { x: c.x + rx * Math.cos(t), y: c.y + ry * Math.sin(t) };
  });
  return {
    outline,
    shape: { cx: round(c.x), cy: round(c.y), rx: round(rx), ry: round(ry) },
    anchor: c,
    area: Math.PI * rx * ry,
  };
}

const stageOf = (raw: Props): number | undefined =>
  isFiniteNumber(raw["stage"]) ? Math.round(raw["stage"]) : undefined;

function partOf(raw: Props, box: Fit): Part {
  const id = asString(raw["id"], "");
  if (id === "") throw new RenderError("every part needs an id");
  const geometry =
    oneOf(raw["kind"], ["polygon", "ellipse"], "polygon") === "ellipse"
      ? ellipsePart(raw, box)
      : polygonPart(raw, box);
  return {
    id,
    label: asString(raw["label"], ""),
    tone: oneOf(raw["tone"], TONES, "muted"),
    stage: stageOf(raw),
    ...geometry,
  };
}

const flowOf = (raw: Props): Flow => ({
  from: asString(raw["from"], ""),
  to: asString(raw["to"], ""),
  label: asString(raw["label"], ""),
  stage: stageOf(raw),
});

/**
 * O(P+F) A step-through with no stage anywhere follows the flows: the source of the first flow is stage 0, flow k is stage
 * k + 1 and brings its target in with it; with no flows, part k is stage k. Moving the step always moves the highlight.
 */
function staged(parts: Part[], flows: Flow[]): { parts: Part[]; flows: Flow[] } {
  if (parts.some((p) => p.stage !== undefined) || flows.some((f) => f.stage !== undefined))
    return { parts, flows };
  if (flows.length === 0) return { parts: parts.map((p, k) => ({ ...p, stage: k })), flows };
  const timed = flows.map((f, k) => ({ ...f, stage: k + 1 }));
  const first = new Map<string, number>([[timed[0]?.from ?? "", 0]]);
  for (const f of timed) if (!first.has(f.to)) first.set(f.to, f.stage);
  return { parts: parts.map((p) => ({ ...p, stage: first.get(p.id) })), flows: timed };
}

/** O(P+F) Refuses duplicate parts and flows that name a missing part; the degradation ladder takes over. */
function assertLinked(parts: readonly Part[], flows: readonly Flow[]): void {
  const ids = new Set(parts.map((p) => p.id));
  if (ids.size !== parts.length) throw new RenderError("part ids must be unique");
  const dangling = flows.find((f) => !ids.has(f.from) || !ids.has(f.to) || f.from === f.to);
  if (dangling)
    throw new RenderError(`flow ${dangling.from} -> ${dangling.to} must join two different parts`);
}

/** O(P*V + F) The parts laid out in `region`, the flows and the step; RenderError for anything it cannot draw faithfully. */
export function parsePartsMap(props: Props, region: Fit): PartsMap {
  const box = fitBox(region, asNumber(props["aspect"], DEFAULT_ASPECT));
  const rawParts = recordList(props["regions"], "regions").map((r) => partOf(r, box));
  if (rawParts.length === 0) throw new RenderError("a parts map needs at least one part");
  const rawFlows = recordList(props["flows"], "flows").map(flowOf);
  assertLinked(rawParts, rawFlows);
  const step = isFiniteNumber(props["step"]) ? props["step"] : undefined;
  const { parts, flows } =
    step === undefined ? { parts: rawParts, flows: rawFlows } : staged(rawParts, rawFlows);
  return { parts, flows, step };
}
