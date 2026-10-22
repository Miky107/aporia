import type { SceneSpec } from "@aporia/core";
import { buildFrames } from "./frames.js";
import type { Props } from "../props/read.js";
import type { LayoutSpec } from "../spec-extensions.js";
import type { DisplayProblem } from "./display-types.js";

/** Independent full-canvas views need separate regions; overlays belong to their frame. */
export function compositionProblems(
  spec: SceneSpec,
  layout: LayoutSpec | undefined,
  width: number,
  height: number,
): DisplayProblem[] {
  const props = spec.primitives as unknown as readonly Props[];
  const frames = buildFrames(layout, props, { width, height });
  return spec.primitives.flatMap((table, index) => {
    if (table.type !== "table") return [];
    return spec.primitives.flatMap((other, j): DisplayProblem[] => {
      if (j === index || !["grid", "axes", "matrix-heat", "table"].includes(other.type)) return [];
      if (other.type === "table" && j < index) return [];
      if (frames.ownerOf(index) !== frames.ownerOf(j)) return [];
      return [
        {
          code: "view_overlap",
          message: `table ${table.id} and ${other.type} ${other.id} occupy the same view; put independent drawings in separate layout.regions with arrange row or column, or use separate figures`,
        },
      ];
    });
  });
}
