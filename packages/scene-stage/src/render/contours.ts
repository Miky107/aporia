import { h, type VNode } from "@aporia/scene-runtime/vdom";
import { pathString } from "../geometry/paths.js";
import { trimPaths } from "../geometry/trim.js";
import type { ResolvedNode, StageContext } from "../types.js";
import { resourceId } from "./ids.js";
const unit = (value: unknown): number => Math.max(0, Math.min(1, Number(value)));

/** Clip the actual contour: SVG dash lengths do not stay calibrated under non-scaling strokes. */
export function contours(node: ResolvedNode, context: StageContext): VNode[] {
  const draw = unit(node.props["draw"]),
    start = unit(node.props["trimStart"]),
    end = Math.max(start, unit(node.props["trimEnd"])),
    finish = start + (end - start) * draw;
  const complete = start === 0 && finish === 1;
  const fill =
    !complete && node.source.fill && draw === 1
      ? [
          h("path", {
            d: pathString(node.paths),
            stroke: "none",
            "fill-opacity": unit(node.props["fillProgress"]),
          }),
        ]
      : [];
  return [
    ...fill,
    h("path", {
      "data-stage-contour": "true",
      d: pathString(trimPaths(node.paths, start, finish)),
      "vector-effect": "non-scaling-stroke",
      ...(complete ? { "fill-opacity": unit(node.props["fillProgress"]) } : { fill: "none" }),
      ...(["arrow", "vectorField"].includes(node.source.kind) && finish === 1
        ? { "marker-end": `url(#${resourceId(context, "arrow")})` }
        : {}),
    }),
  ];
}
