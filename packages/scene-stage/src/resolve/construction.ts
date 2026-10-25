import type { StageNode } from "../schema.js";
import type { NodePose } from "./properties.js";
const CONTOURS = new Set([
  "group",
  "tracker",
  "rect",
  "circle",
  "ellipse",
  "line",
  "arrow",
  "polygon",
  "path",
  "plot",
  "area",
  "vectorField",
  "trace",
  "outline",
  "underline",
  "brace",
  "math",
  "matrix",
  "svg",
]);

/** Unsupported construction must not silently show a completed object at a fractional draw state. */
export function validateConstruction(node: StageNode, pose: NodePose): void {
  if (CONTOURS.has(node.kind)) return;
  const draw = Math.max(0, Math.min(1, Number(pose["draw"])));
  if (
    (draw > 0 && draw < 1) ||
    Number(pose["trimStart"]) > 0 ||
    Number(pose["trimEnd"]) < 1 ||
    Number(pose["fillProgress"]) < 1
  )
    throw new Error(
      `contour construction is unsupported for ${node.kind}; use opacity or growth, or explicit SVG/math paths`,
    );
}
