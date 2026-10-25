import { h, type Attrs, type VNode } from "@aporia/scene-runtime/vdom";
import { immutable } from "@aporia/scene-runtime/motion";
import { parsePath, pathString, type Subpath } from "../geometry/paths.js";
import { trimPaths } from "../geometry/trim.js";
import { svgLength, type SvgViewport } from "../math/svg-shapes.js";
import type { GraphicEffect } from "./graphic-effects.js";
import { STAGE_LIMITS } from "../schema.js";
import { graphicCache } from "../math/cache.js";
export function constructGraphic(
  node: VNode,
  attrs: Attrs,
  effect: GraphicEffect,
  context: { viewport: SvgViewport; budget: { points: number } },
): VNode | undefined {
  if (effect.draw >= 1 && effect.start <= 0 && effect.end >= 1) return;
  if (!["path", "rect", "circle", "ellipse", "line", "polygon", "polyline"].includes(node.tag))
    return;
  const paths = graphicPaths(node, context.viewport);
  context.budget.points += paths.reduce((n, path) => n + path.points.length, 0);
  if (context.budget.points > STAGE_LIMITS.points)
    throw new Error("graphic contour exceeds point budget");
  return clippedGraphic(node, attrs, effect, paths);
}

export function graphicViewport(node: VNode, parent: SvgViewport): SvgViewport {
  if (node.tag !== "svg") return parent;
  const raw = node.attrs["viewBox"];
  if (raw !== undefined) {
    const [x, y, width, height] = String(raw)
      .trim()
      .split(/[ ,\s]+/)
      .map(Number);
    if (
      ![x, y, width, height].every((v) => v !== undefined && Number.isFinite(v)) ||
      Number(width) <= 0 ||
      Number(height) <= 0
    )
      throw new Error("invalid graphic viewport");
    return { width: Number(width), height: Number(height) };
  }
  return {
    width: svgLength(node.attrs["width"], parent.width, parent.width),
    height: svgLength(node.attrs["height"], parent.height, parent.height),
  };
}
export function graphicPaths(node: VNode, viewport: SvgViewport): readonly Subpath[] {
  const key = `${String(viewport.width)}:${String(viewport.height)}`,
    prior = graphicCache.get(node);
  if (prior?.kind === "contour" && prior.key === key) return prior.paths;
  const paths = parsePath(shapePath(node, viewport));
  if (Object.isFrozen(node) && Object.isFrozen(node.attrs))
    graphicCache.set(
      node,
      { kind: "contour", key, paths: immutable(paths) },
      new TextEncoder().encode(JSON.stringify(node)).byteLength +
        2048 +
        paths.reduce((sum, p) => sum + 256 + p.points.length * 256, 0),
    );
  return paths;
}
export function clippedGraphic(
  node: VNode,
  attrs: Attrs,
  effect: GraphicEffect,
  paths: readonly Subpath[],
): VNode {
  const finish = effect.start + Math.max(0, effect.end - effect.start) * effect.draw;
  const outline = { ...attrs, d: pathString(trimPaths(paths, effect.start, finish)), fill: "none" };
  if (effect.draw < 1 || effect.fillPaint === "none") return h("path", outline, []);
  const container = Object.fromEntries(
    Object.entries(attrs).filter(([key]) =>
      ["id", "transform", "opacity", "data-math-part"].includes(key),
    ),
  );
  const child = Object.fromEntries(
    Object.entries(attrs).filter(([key]) => !Object.hasOwn(container, key)),
  );
  return h("g", container, [
    h(node.tag, { ...child, stroke: "none" }, node.children),
    h("path", { ...child, d: outline.d, fill: "none" }, []),
  ]);
}
function shapePath(node: VNode, viewport: SvgViewport): string {
  const x = (key: string) => svgLength(node.attrs[key], viewport.width),
    y = (key: string) => svgLength(node.attrs[key], viewport.height);
  if (node.tag === "path") return String(node.attrs["d"] ?? "");
  if (node.tag === "rect") return rectangle(node.attrs, viewport);
  if (["circle", "ellipse"].includes(node.tag)) return oval(node, viewport);
  if (node.tag === "line")
    return `M${String(x("x1"))},${String(y("y1"))}L${String(x("x2"))},${String(y("y2"))}`;
  return polygon(node);
}
function oval(node: VNode, viewport: SvgViewport): string {
  const r = svgLength(node.attrs["r"], Math.hypot(viewport.width, viewport.height) / Math.SQRT2),
    rx = node.tag === "circle" ? r : svgLength(node.attrs["rx"], viewport.width),
    ry = node.tag === "circle" ? r : svgLength(node.attrs["ry"], viewport.height),
    cx = svgLength(node.attrs["cx"], viewport.width),
    cy = svgLength(node.attrs["cy"], viewport.height);
  if (rx < 0 || ry < 0) throw new Error("negative graphic radius");
  return `M${String(cx - rx)},${String(cy)}a${String(rx)},${String(ry)} 0 1 0 ${String(2 * rx)},0a${String(rx)},${String(ry)} 0 1 0 ${String(-2 * rx)},0Z`;
}
function polygon(node: VNode): string {
  const points = String(node.attrs["points"] ?? "")
    .trim()
    .split(/[ ,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (points.length % 2 || !points.every(Number.isFinite))
    throw new Error("invalid graphic points");
  return (
    points.map((p, i) => `${i % 2 ? "," : i ? "L" : "M"}${String(p)}`).join("") +
    (node.tag === "polygon" ? "Z" : "")
  );
}
function rectangle(attrs: Attrs, viewport: SvgViewport): string {
  const x = svgLength(attrs["x"], viewport.width),
    y = svgLength(attrs["y"], viewport.height),
    w = svgLength(attrs["width"], viewport.width),
    h = svgLength(attrs["height"], viewport.height),
    rx = Math.min(
      w / 2,
      attrs["rx"] === undefined
        ? svgLength(attrs["ry"], viewport.height)
        : svgLength(attrs["rx"], viewport.width),
    ),
    ry = Math.min(
      h / 2,
      attrs["ry"] === undefined
        ? svgLength(attrs["rx"], viewport.width)
        : svgLength(attrs["ry"], viewport.height),
    );
  if (Math.min(w, h, rx, ry) < 0) throw new Error("negative graphic rectangle");
  return `M${String(x + rx)},${String(y)}H${String(x + w - rx)}A${String(rx)},${String(ry)} 0 0 1 ${String(x + w)},${String(y + ry)}V${String(y + h - ry)}A${String(rx)},${String(ry)} 0 0 1 ${String(x + w - rx)},${String(y + h)}H${String(x + rx)}A${String(rx)},${String(ry)} 0 0 1 ${String(x)},${String(y + h - ry)}V${String(y + ry)}A${String(rx)},${String(ry)} 0 0 1 ${String(x + rx)},${String(y)}Z`;
}
