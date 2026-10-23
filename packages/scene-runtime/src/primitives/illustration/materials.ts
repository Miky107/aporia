import { parseTextExpr, evalTextExpr } from "@aporia/core";
import { h, type AttrInput, type VNode } from "../../vdom/index.js";
import {
  ACCENT_SOFT,
  GRID_LINE,
  SURFACE,
  TEXT_INK,
  TEXT_MUTED,
  color,
  themed,
} from "../shared/tones.js";
import type { RenderCtx } from "../types.js";

/** Named semantic paints are flat; physical surfaces own shading, edges and contact shadows. */
export const MATERIALS = [
  "bone",
  "cartilage",
  "muscle",
  "ligament",
  "tissue",
  "fluid",
  "membrane",
  "metal",
  "steel",
  "plastic",
  "glass",
  "wood",
  "concrete",
  "rubber",
  "paper",
  "screen",
  "wire",
  "light",
  "accent",
  "tension",
  "muted",
  "ink",
  "ghost",
] as const;
export type Material = (typeof MATERIALS)[number];

/** Ramp palette slots; semantic roles use flat paints when rendering shapes. */
type Ramped = Exclude<Material, "ink" | "ghost">;

/**
 * Light-theme stops (highlight, body, shade, edge); hosts override each through `--scene-mat-<token>-<stop>`. Names the
 * assembly primitive shares (bone, metal...) keep its values, and `accent` reads the assembly's `lit` ramp, so one set of
 * tokens themes both.
 */
const RAMPS: Readonly<Record<Ramped, readonly [string, string, string, string]>> = {
  bone: ["#fffdf8", "#eee4d0", "#d2c3a4", "#9c8a66"],
  cartilage: ["#f4fbf9", "#dcefe9", "#b9dcd2", "#6fa596"],
  muscle: ["#f7dccf", "#e2a38c", "#c06e58", "#95503d"],
  ligament: ["#fbf6ee", "#e8d9c0", "#cbb592", "#97805a"],
  tissue: ["#fbeee8", "#f0c9b8", "#d99a85", "#a8644f"],
  fluid: ["#eaf3fb", "#a9cdec", "#5b97c9", "#3c74a5"],
  membrane: ["#fdf3f5", "#f2d3da", "#dba9b5", "#a8707f"],
  metal: ["#f5f7f9", "#c9d1d8", "#8d99a5", "#5d6873"],
  steel: ["#eef2f6", "#b4bfca", "#7a8896", "#4b5864"],
  plastic: ["#f7f8fa", "#dfe3e8", "#bcc4cd", "#7d8894"],
  glass: ["#f4fbff", "#e3f2fa", "#c4e1ef", "#7fb3cc"],
  wood: ["#f6e9d6", "#d9b88c", "#b08a5c", "#7d5f3b"],
  concrete: ["#f2f1ee", "#d4d2cc", "#aeaba3", "#7d7a72"],
  rubber: ["#6b6f74", "#45494e", "#2c2f33", "#1b1d20"],
  paper: ["#ffffff", "#fbfaf6", "#ece9e0", "#b9b4a6"],
  screen: ["#3a4652", "#26313b", "#161d24", "#0d1217"],
  wire: ["#f0d8b8", "#c98d4b", "#9a6430", "#6d4520"],
  light: ["#fffbe6", "#fff1a8", "#f7d95c", "#c9a227"],
  accent: ["#e6fbf6", "#5ccbb7", "#0c7a6a", "#0a6457"],
  tension: ["#fde9e2", "#ef9c82", "#c4472a", "#9e3a22"],
  muted: ["#f3f5f7", "#d5dbe1", "#aeb7c0", "#8b96a1"],
};

const STOPS = ["hi", "mid", "lo", "edge"] as const;
type Stop = (typeof STOPS)[number];

/** Materials that are see-through, glow or sit flat on a surface: no contact shadow. */
const FLAT: ReadonlySet<Material> = new Set([
  "glass",
  "light",
  "screen",
  "paper",
  "fluid",
  "membrane",
  "wire",
  "ghost",
  "ink",
  "muted",
]);
const SEE_THROUGH: Readonly<Partial<Record<Material, number>>> = {
  glass: 0.55,
  fluid: 0.8,
  membrane: 0.8,
  light: 0.9,
};

const token = (m: Ramped): string => (m === "accent" ? "lit" : m);

/** O(1) The themed colour of one stop of a ramped material. */
export const stopColor = (m: Ramped, stop: Stop): string =>
  themed(`mat-${token(m)}-${stop}`, RAMPS[m][STOPS.indexOf(stop)] ?? "#999999");

const isMaterial = (value: unknown): value is Material => MATERIALS.some((m) => m === value);

/** O(1) A material prop, `fallback` when it is absent or unknown. */
export const materialOf = (value: unknown, fallback: Material): Material =>
  isMaterial(value) ? value : fallback;

/**
 * O(branches) The material in force: `tone` (a material name or a text expression over the params) wins over
 * `material` when it names one.
 */
export function toneOf(
  props: Readonly<Record<string, unknown>>,
  fallback: Material,
  ctx: Pick<RenderCtx, "evalExpr">,
): Material {
  const base = materialOf(props["material"], fallback);
  const tone = props["tone"];
  if (typeof tone !== "string") return base;
  return materialOf(
    evalTextExpr(parseTextExpr(tone), (source) => ctx.evalExpr(source)),
    base,
  );
}

export const gradientId = (prefix: string, m: Material): string => `${prefix}-mat-${m}`;
export const shadowId = (prefix: string): string => `${prefix}-shadow`;

/** How a leaf is painted. */
export interface LookInput {
  readonly material: Material;
  /** Closed shapes take a semantic fill or physical gradient; open shapes are strokes only. */
  readonly filled: boolean;
  readonly strokeWidth: number | undefined;
  readonly prefix: string;
}

/** Semantic marks use the scene palette so labels and outlines remain legible in either theme. */
const semanticColor = (m: Material): string | undefined =>
  m === "accent" || m === "tension" ? color(m) : undefined;

const outlineColor = (m: Ramped): string => semanticColor(m) ?? stopColor(m, "lo");

/** Abstract marks use flat semantic washes rather than physical surface lighting. */
function semanticLook(
  m: Material,
  filled: boolean,
  width: number | undefined,
): AttrInput | undefined {
  if (m !== "accent" && m !== "tension" && m !== "muted") return undefined;
  const fill =
    m === "muted" ? SURFACE : m === "accent" ? ACCENT_SOFT : themed("tension-soft", "#fbe7e0");
  const stroke = m === "muted" ? (filled ? GRID_LINE : TEXT_MUTED) : color(m);
  return {
    fill: filled ? fill : "none",
    stroke,
    "stroke-width": width ?? 1.2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  };
}

/** O(1) Text uses semantic scene colors, paper-white contrast or a physical material edge. */
export const textLook = (m: Material): AttrInput => ({
  fill:
    semanticColor(m) ??
    (m === "ink" || m === "ghost"
      ? TEXT_INK
      : m === "muted"
        ? TEXT_MUTED
        : stopColor(m, m === "paper" ? "hi" : "edge")),
});

export const hatchId = (prefix: string): string => `${prefix}-hatch`;

/** O(1) Diagonal lines a `pattern: hatch` shape lays over its fill (a cut, a hidden or removed part). */
const hatch = (prefix: string): VNode =>
  h(
    "pattern",
    {
      id: hatchId(prefix),
      width: 6,
      height: 6,
      patternUnits: "userSpaceOnUse",
      patternTransform: "rotate(45)",
    },
    [h("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: TEXT_MUTED, "stroke-width": 1.2 })],
  );

/** O(1) Paint attributes of a shape in a material. */
export function lookOf({ material: m, filled, strokeWidth, prefix }: LookInput): AttrInput {
  if (m === "ghost")
    return {
      fill: "none",
      stroke: TEXT_MUTED,
      "stroke-width": strokeWidth ?? 1.5,
      "stroke-dasharray": "5 4",
    };
  if (m === "ink")
    return {
      fill: filled ? TEXT_INK : "none",
      stroke: TEXT_INK,
      "stroke-width": strokeWidth ?? 1.5,
    };
  const semantic = semanticLook(m, filled, strokeWidth);
  if (semantic) return semantic;
  return physicalLook(m, filled, strokeWidth, prefix);
}

/** O(1) Physical surface lighting, distinct from semantic diagram marks. */
function physicalLook(
  m: Ramped,
  filled: boolean,
  strokeWidth: number | undefined,
  prefix: string,
): AttrInput {
  const edge = stopColor(m, "edge");
  if (!filled)
    return {
      fill: "none",
      stroke: outlineColor(m),
      "stroke-width": strokeWidth ?? 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    };
  return {
    fill: `url(#${gradientId(prefix, m)})`,
    "fill-opacity": SEE_THROUGH[m],
    stroke: edge,
    "stroke-width": strokeWidth ?? 1.2,
    "stroke-linejoin": "round",
    filter: FLAT.has(m) ? undefined : `url(#${shadowId(prefix)})`,
  };
}

/** O(1) A fill shading from the top-left highlight to the bottom-right shade. */
const gradient = (prefix: string, m: Ramped): VNode =>
  h("linearGradient", { id: gradientId(prefix, m), x1: 0, y1: 0, x2: 0.85, y2: 1 }, [
    h("stop", { offset: 0, style: `stop-color:${stopColor(m, "hi")}` }),
    h("stop", { offset: 0.55, style: `stop-color:${stopColor(m, "mid")}` }),
    h("stop", { offset: 1, style: `stop-color:${stopColor(m, "lo")}` }),
  ]);

const isRamped = (m: Material): m is Ramped =>
  m !== "ink" && m !== "ghost" && m !== "accent" && m !== "tension" && m !== "muted";

/** O(materials) One gradient per filled material in use, the soft contact shadow and the hatch when a shape asks for it. */
export function materialDefs(prefix: string, used: ReadonlySet<Material>, hatched = false): VNode {
  const ramps = [...used]
    .filter(isRamped)
    .sort()
    .map((m) => gradient(prefix, m));
  const shadow = h("filter", { id: shadowId(prefix), x: -0.2, y: -0.2, width: 1.4, height: 1.4 }, [
    h("feDropShadow", {
      dx: 1,
      dy: 2,
      stdDeviation: 2,
      style: "flood-color:var(--scene-shadow, #1b2630);flood-opacity:0.22",
    }),
  ]);
  const needsShadow = [...used].some((m) => isRamped(m) && !FLAT.has(m));
  return h("defs", {}, [
    ...ramps,
    ...(needsShadow ? [shadow] : []),
    ...(hatched ? [hatch(prefix)] : []),
  ]);
}
