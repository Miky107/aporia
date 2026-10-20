import type { SceneSpec } from "@aporia/core";
import { createContext } from "../context.js";
import type { Props } from "../props/read.js";
import { h, toSvgString, type VNode } from "../vdom/index.js";
import type { PrimitiveDef, RenderCtx } from "./types.js";

const MODEL: SceneSpec["model"] = { kind: "dataset", data: { x: [0], y: [0] }, checks: [] };

export const contextFor = (props: readonly Props[], width: number, height: number, data?: Record<string, unknown>): RenderCtx =>
  createContext({ model: data ? { ...MODEL, data } : MODEL, props, params: {}, width, height, reducedMotion: false });

export interface Drawn {
  readonly nodes: VNode[];
  readonly svg: string;
  readonly ctx: RenderCtx;
}

/** Renders `def` for `props[index]` inside an svg of the given size. */
export function draw(def: PrimitiveDef, props: readonly Props[], index: number, size: { width: number; height: number } = { width: 480, height: 220 }): Drawn {
  const { width, height } = size;
  const ctx = contextFor(props, width, height);
  const nodes = def.render(props[index] ?? {}, ctx);
  const svg = toSvgString(h("svg", { xmlns: "http://www.w3.org/2000/svg", width, height, viewBox: `0 0 ${String(width)} ${String(height)}` }, nodes));
  return { nodes, svg, ctx };
}

const X_ATTRS = ["x", "x1", "x2", "cx"];
const Y_ATTRS = ["y", "y1", "y2", "cy"];

/** Collects every geometry attribute outside `[0, limit]` (empty when the drawing is bounded). */
export function outOfBounds(node: VNode, width: number, height: number): string[] {
  const bad: string[] = [];
  const check = (names: readonly string[], limit: number): void => {
    for (const name of names) {
      const value = node.attrs[name];
      if (typeof value === "number" && (value < -0.01 || value > limit + 0.01)) bad.push(`${node.tag}.${name}=${String(value)}`);
    }
  };
  check(X_ATTRS, width);
  check(Y_ATTRS, height);
  for (const child of node.children) if (typeof child !== "string") bad.push(...outOfBounds(child, width, height));
  return bad;
}
