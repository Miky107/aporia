import type { Bounds, CompiledStage, Point, StageContext } from "../types.js";
import type { StageNode } from "../schema.js";
import { bounds } from "../geometry/affine.js";
import { geometry, vectorField } from "../geometry/generate.js";
import type { Subpath } from "../geometry/paths.js";
import type { NodePose } from "./properties.js";
import { parsePath } from "../geometry/paths.js";
import { resolveGraphicBounds } from "./graphic.js";

const topology = new WeakMap<StageNode, readonly boolean[]>();
function closed(node: StageNode, index: number): boolean {
  let flags = topology.get(node);
  if (!flags) {
    flags = node.d
      ? parsePath(node.d, 4).map((p) => p.closed)
      : [
          node.kind === "polygon" ||
            node.kind === "rect" ||
            node.kind === "circle" ||
            node.kind === "ellipse",
        ];
    topology.set(node, flags);
  }
  return flags[index] ?? false;
}

export function localPaths(
  stage: CompiledStage,
  node: StageNode,
  props: NodePose,
  context: StageContext,
): Subpath[] {
  const raw = props["paths"];
  if (Array.isArray(raw))
    return raw.map((path, index) => ({
      closed: closed(node, index),
      points: (path as number[][]).map(([x = 0, y = 0]) => ({ x, y })),
    }));
  if (node.kind === "trace") {
    const end = Math.max(
      node.domain[0] + 1e-9,
      Math.min(node.domain[1], context.time ?? node.domain[0]),
    );
    return geometry(
      stage,
      { ...node, kind: "plot", domain: [Math.max(node.domain[0], end - node.window), end] },
      props,
      context.params,
    );
  }
  if (node.kind === "vectorField") return vectorField(stage, node, context.params);
  if (Array.isArray(props["points"]))
    return [
      {
        closed: node.kind === "polygon",
        points: (props["points"] as number[][]).map(([x = 0, y = 0]) => ({ x, y })),
      },
    ];
  return geometry(stage, node, props, context.params);
}
export function localBounds(
  node: StageNode,
  props: NodePose,
  paths: readonly Subpath[],
  context: StageContext,
): Bounds {
  if (node.kind === "tracker") return { x: 0, y: 0, width: 0, height: 0 };
  if (paths.length) return bounds(paths.flatMap((p) => p.points));
  const graphic = resolveGraphicBounds(node, props, context);
  if (graphic) return graphic;
  if (node.kind === "text" || node.kind === "number") return textBounds(node, props, context);
  if (node.kind === "svg")
    return { x: 0, y: 0, width: Number(props["width"]), height: Number(props["height"]) };
  return { x: 0, y: 0, width: Number(props["width"]), height: Number(props["height"]) };
}
function textBounds(node: StageNode, props: NodePose, context: StageContext): Bounds {
  const size = Number(props["fontSize"]);

  const text =
    node.kind === "number"
      ? new Intl.NumberFormat(context.locale, { maximumFractionDigits: 4 }).format(
          Number(props["value"]),
        )
      : String(props["text"] ?? "");
  const measured = context.measureTextBounds?.(text, size);
  if (measured) return measured;
  const width = textWidth(text, size, context);
  return { x: 0, y: 0, width, height: size * 1.3 };
}
function textWidth(text: string, size: number, context: StageContext): number {
  return (
    context.measureText?.(text, size) ??
    [...new Intl.Segmenter(context.locale).segment(text)].length * size * 0.62
  );
}
export function anchor(bounds: Bounds, side: string): Point {
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
  const positions: Readonly<Record<string, Point>> = {
    top: { x, y: bounds.y },
    bottom: { x, y: bounds.y + bounds.height },
    left: { x: bounds.x, y },
    right: { x: bounds.x + bounds.width, y },
    center: { x, y },
  };
  return positions[side] ?? { x, y };
}
