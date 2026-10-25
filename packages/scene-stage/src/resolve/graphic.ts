import type { Bounds, StageContext, Matrix2, MathGraphic } from "../types.js";
import type { StageNode } from "../schema.js";
import type { NodePose } from "./properties.js";
import { graphicBounds } from "../math/graphic-bounds.js";
import { IDENTITY } from "../geometry/affine.js";
/** SVG letterboxing and mathematical font scaling use the exact same mapping as their renderer. */
export function resolveGraphicBounds(
  node: StageNode,
  props: NodePose,
  context: StageContext,
  target: { readonly part?: string; readonly matrix?: Matrix2 } = {},
): Bounds | undefined {
  const graphic = graphicFor(node, context);
  if (!graphic) return undefined;
  const size =
      node.kind === "svg"
        ? Math.min(Number(props["width"]) / graphic.width, Number(props["height"]) / graphic.height)
        : Number(props["fontSize"]),
    viewport =
      node.kind === "svg"
        ? { width: Number(props["width"]), height: Number(props["height"]) }
        : { width: graphic.width * size, height: graphic.height * size };
  return graphicBounds(
    graphic,
    {
      id: node.id,
      size,
      pose: context.pose ?? {},
      memo: context,
      matrix: target.matrix ?? IDENTITY,
      viewport,
    },
    target.part,
  );
}

function graphicFor(node: StageNode, context: StageContext): MathGraphic | undefined {
  return node.kind === "svg"
    ? context.prepared?.graphics?.[node.id]
    : context.prepared?.math[node.id];
}
