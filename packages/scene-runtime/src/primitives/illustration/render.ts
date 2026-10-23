import { asString, type Props } from "../../props/read.js";
import { h, type AttrInput, type VNode } from "../../vdom/index.js";
import { cssMatrix, isIdentity, type Matrix, type Pt } from "../assembly/geometry.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { uiText } from "../shared/text.js";
import { TEXT_MUTED } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { shapeAttrs } from "./geometry.js";
import { hatchId, lookOf, materialDefs, textLook, toneOf, type Material } from "./materials.js";
import { flatten, type Part } from "./parts.js";
import { placeIllustration, restRig, type PlacedIllustration, type Rig } from "./place.js";
import { isOn, springPoints, type LinkLine } from "./rig.js";

/** Material of a part or link that names none. */
const PLAIN: Material = "muted";
/** Closed shapes take a fill; lines and polylines are strokes. */
const OPEN: ReadonlySet<string> = new Set(["line", "polyline"]);
const CAPTION_CHAR_W = 6.2;

/** What painting one illustration reads. */
interface Paint {
  readonly rig: Rig;
  readonly ctx: RenderCtx;
  readonly prefix: string;
  /** Materials painted with a gradient, collected while painting so `<defs>` holds only those. */
  readonly used: Set<Material>;
  /** Whether a shape asked for the hatch, so `<defs>` holds it. */
  hatched: boolean;
}

const r2 = (v: number): string => String(Math.round(v * 100) / 100);
const pointList = (pts: readonly Pt[]): string => pts.map((p) => `${r2(p.x)},${r2(p.y)}`).join(" ");

const sameMatrix = (a: Matrix, b: Matrix): boolean =>
  a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 1e-6);

const tagOf = (part: Part): string => (part.el === "group" ? "g" : part.el);

/** O(1) The leaf again, filled with diagonal lines and unstroked, laid over its own paint; never hit. */
function hatchOver(part: Part, attrs: AttrInput, paint: Paint): VNode[] {
  if (part.props["pattern"] !== "hatch" || part.el === "text") return [];
  paint.hatched = true;
  return [
    h(tagOf(part), {
      ...shapeAttrs(part, paint.rig.read),
      transform: attrs["transform"],
      opacity: attrs["opacity"],
      fill: `url(#${hatchId(paint.prefix)})`,
      stroke: "none",
      "pointer-events": "none",
    }),
  ];
}

/** O(1) A leaf's shape in its material: the gradient for closed shapes, a stroke for open ones, ink for text. */
function leafNode(part: Part, attrs: AttrInput, paint: Paint): VNode {
  const material = toneOf(part.props, part.el === "text" ? "ink" : PLAIN, paint.ctx);
  const geometry: AttrInput = { ...attrs, ...shapeAttrs(part, paint.rig.read) };
  if (part.el === "text")
    return uiText({ ...geometry, ...textLook(material) }, asString(part.props["text"], ""));
  const filled = !OPEN.has(part.el) && part.props["fill"] !== false;
  if (filled) paint.used.add(material);
  const strokeWidth =
    typeof part.props["strokeWidth"] === "number" ? part.props["strokeWidth"] : undefined;
  return h(tagOf(part), {
    ...geometry,
    ...lookOf({ material, filled, strokeWidth, prefix: paint.prefix }),
  });
}

/** O(subtree) A part and its children as posed now; hidden parts draw nothing. */
function partNode(part: Part, paint: Paint): VNode[] {
  const posed = paint.rig.pose.get(part.id);
  if (!posed?.shown) return [];
  const attrs = {
    "data-part": part.id,
    "aria-label": asString(part.props["label"], "") || undefined,
    transform: isIdentity(posed.local) ? undefined : cssMatrix(posed.local),
    opacity: posed.opacity < 1 ? posed.opacity : undefined,
  };
  if (part.el !== "group") return [leafNode(part, attrs, paint), ...hatchOver(part, attrs, paint)];
  return [
    h(
      "g",
      attrs,
      part.children.flatMap((child) => partNode(child, paint)),
    ),
  ];
}

/** O(coils) A link redrawn between its anchors: a straight stroke, or a zigzag when it is a spring. */
function linkNode(link: LinkLine, paint: Paint): VNode[] {
  if (!link.shown) return [];
  const material = toneOf(link.props, PLAIN, paint.ctx);
  const width = paint.rig.read(link.props["width"], 3);
  const coils = typeof link.props["coils"] === "number" ? link.props["coils"] : undefined;
  const pts =
    link.props["spring"] === true
      ? springPoints(link.from, link.to, coils, Math.max(width * 1.6, 6))
      : [link.from, link.to];
  const look = lookOf({ material, filled: false, strokeWidth: width, prefix: paint.prefix });
  return [h("polyline", { "data-link": link.id, points: pointList(pts), ...look })];
}

/** The rest pose drawn faint, so it reads as where the parts were and never as a selection. */
const GHOST_OPACITY = 0.4;
const GHOST_STROKE = 1.2;

/** O(subtree) The `ghost: true` parts and everything inside them, in drawing order. */
const ghosted = (parts: readonly Part[]): Part[] =>
  parts.flatMap((p) => (p.props["ghost"] === true ? flatten([p]) : ghosted(p.children)));

/** O(attrs) Whether two leaves' geometry attributes match. */
const sameShape = (a: AttrInput, b: AttrInput): boolean =>
  Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);

/**
 * O(size of the part) A leaf's own shape where it was at rest, with the rest transform from the drawing's origin, so it
 * shares the pivot of the part drawn now. Nothing for a group, a text, a leaf hidden at rest or now (no withheld part
 * leaks through its ghost), or one that has neither moved nor changed shape.
 */
function ghostShape(leaf: Part, rest: Rig, now: Rig): VNode[] {
  const was = rest.pose.get(leaf.id);
  const is = now.pose.get(leaf.id);
  if (leaf.el === "group" || leaf.el === "text" || was?.shown !== true || is?.shown !== true)
    return [];
  const geometry = shapeAttrs(leaf, rest.read);
  if (sameMatrix(was.world, is.world) && sameShape(geometry, shapeAttrs(is.part, now.read)))
    return [];
  const transform = isIdentity(was.world) ? undefined : cssMatrix(was.world);
  return [h(tagOf(leaf), { "data-ghost": leaf.id, ...geometry, transform })];
}

/**
 * O(parts) to find the `ghost: true` parts, then O(moving parts) drawn: their outlines at the initial params, dashed in
 * muted ink and faint, with no box around them. Decorative: hidden from assistive tech, never hit, and carrying no
 * `data-part`, so highlights and callouts only ever land on the parts drawn now.
 */
function ghostLayer(props: Props, placed: PlacedIllustration, ctx: RenderCtx): VNode[] {
  if (!isOn(props["showGhost"], placed.rig.read)) return [];
  const rest = restRig(props, ctx);
  if (!rest) return [];
  const shapes = ghosted(rest.parts).flatMap((leaf) => ghostShape(leaf, rest, placed.rig));
  if (shapes.length === 0) return [];
  const look = lookOf({ material: "ghost", filled: false, strokeWidth: GHOST_STROKE, prefix: "" });
  const decorative = { "aria-hidden": "true", "pointer-events": "none", opacity: GHOST_OPACITY };
  return [h("g", { "data-layer": "ghost", ...decorative, ...look }, shapes)];
}

/** O(1) The one-line caption under the drawing and its callout columns, muted and cut to the region's width. */
function captionNode(props: Props, placed: PlacedIllustration, ctx: RenderCtx): VNode[] {
  const caption = asString(props["caption"], "");
  if (caption === "") return [];
  const max = charsFitting(ctx.width - 24, CAPTION_CHAR_W);
  // Under the callout columns when there are any, so it never runs into their text; else right under the drawing.
  const columns = placed.left.w > 0 || placed.right.w > 0;
  const bottom = columns
    ? Math.max(placed.left.y + placed.left.h, placed.right.y + placed.right.h)
    : 0;
  const y = Math.max(placed.drawing.y + placed.drawing.h, bottom) + 16;
  return [
    uiText(
      { x: ctx.width / 2, y, "text-anchor": "middle", "font-size": 11, fill: TEXT_MUTED },
      ellipsize(caption, max),
    ),
  ];
}

/**
 * O(parts + links + path chars) The rigged drawing fitted to its region: reference ghosts below, the parts as posed now,
 * the links redrawn between their anchors, then the caption. Callouts pointing into it are drawn by `callouts`.
 */
export function renderIllustration(props: Props, ctx: RenderCtx): VNode[] {
  const placed = placeIllustration(props, ctx);
  const id = asString(props["id"], "");
  const paint: Paint = {
    rig: placed.rig,
    ctx,
    prefix: `ill-${id}`,
    used: new Set(),
    hatched: false,
  };
  const parts = placed.rig.parts.flatMap((part) => partNode(part, paint));
  const links = placed.rig.links.flatMap((link) => linkNode(link, paint));
  const drawing = h("g", { transform: cssMatrix(placed.fit) }, [
    ...ghostLayer(props, placed, ctx),
    ...parts,
    ...links,
  ]);
  return [
    h("g", { "data-primitive": "illustration", "data-id": id }, [
      materialDefs(paint.prefix, paint.used, paint.hatched),
      drawing,
      ...captionNode(props, placed, ctx),
    ]),
  ];
}
