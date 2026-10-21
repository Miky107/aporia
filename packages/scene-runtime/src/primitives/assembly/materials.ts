import { h, type VNode } from "../../vdom/index.js";
import { themed } from "../shared/tones.js";
import type { Material } from "./model.js";

/** A shading: the material ramps plus the two state ramps a piece can take. */
export type Paint = Exclude<Material, "ghost"> | "lit" | "tension";

/** Light-theme stops (highlight, body, shade, edge); hosts override each through `--scene-mat-<paint>-<stop>`. */
const RAMPS: Readonly<Record<Paint, readonly [string, string, string, string]>> = {
  tissue: ["#fbeee8", "#f0c9b8", "#d99a85", "#a8644f"],
  muscle: ["#f7dccf", "#e2a38c", "#c06e58", "#95503d"],
  bone: ["#fffdf8", "#eee4d0", "#d2c3a4", "#9c8a66"],
  cartilage: ["#f4fbf9", "#dcefe9", "#b9dcd2", "#6fa596"],
  fluid: ["#eaf3fb", "#a9cdec", "#5b97c9", "#3c74a5"],
  metal: ["#f5f7f9", "#c9d1d8", "#8d99a5", "#5d6873"],
  glass: ["#f4fbff", "#e3f2fa", "#c4e1ef", "#7fb3cc"],
  fiber: ["#efe6d2", "#bba57c", "#9b8762", "#6f5f41"],
  lit: ["#e6fbf6", "#5ccbb7", "#0c7a6a", "#0a6457"],
  tension: ["#fde9e2", "#ef9c82", "#c4472a", "#9e3a22"],
};

const STOPS = ["hi", "mid", "lo", "edge"] as const;
type Stop = (typeof STOPS)[number];

/** O(1) The themed colour of one stop of a paint. */
export const stopColor = (paint: Paint, stop: Stop): string =>
  themed(`mat-${paint}-${stop}`, RAMPS[paint][STOPS.indexOf(stop)] ?? "#999999");

export const gradientId = (prefix: string, paint: Paint): string => `${prefix}-${paint}`;
export const shadowId = (prefix: string): string => `${prefix}-shadow`;

/** O(1) A fill that shades a piece from its top-left highlight to its bottom-right shade. */
const gradient = (prefix: string, paint: Paint): VNode =>
  h("linearGradient", { id: gradientId(prefix, paint), x1: 0, y1: 0, x2: 0.85, y2: 1 }, [
    h("stop", { offset: 0, style: `stop-color:${stopColor(paint, "hi")}` }),
    h("stop", { offset: 0.55, style: `stop-color:${stopColor(paint, "mid")}` }),
    h("stop", { offset: 1, style: `stop-color:${stopColor(paint, "lo")}` }),
  ]);

/** O(1) The soft contact shadow every solid piece casts. */
const shadow = (prefix: string): VNode =>
  h("filter", { id: shadowId(prefix), x: -0.2, y: -0.2, width: 1.4, height: 1.4 }, [
    h("feDropShadow", {
      dx: 1.2,
      dy: 2.6,
      stdDeviation: 2.4,
      style: "flood-color:var(--scene-shadow, #1b2630);flood-opacity:0.24",
    }),
  ]);

/** O(paints) The `<defs>` an assembly needs: one gradient per paint it uses and the shadow filter. */
export function materialDefs(prefix: string, paints: ReadonlySet<Paint>): VNode {
  return h("defs", {}, [...[...paints].sort().map((p) => gradient(prefix, p)), shadow(prefix)]);
}
