import type { MotionFrame } from "@aporia/scene-runtime/motion";
import type { CompiledStage } from "./types.js";
const REST = {
  x: 0,
  y: 0,
  rotate: 0,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  visible: 1,
  draw: 1,
  fillProgress: 1,
  growth: 1,
  affine: [1, 0, 0, 1, 0, 0],
} as const;
/** Part tracks need explicit rest poses even before the first state mentions them. */
export function partBaselines(stage: CompiledStage): MotionFrame {
  const result: Record<string, MotionFrame[string]> = {};
  for (const node of stage.order) {
    const parts =
      node.kind === "matrix"
        ? (node.values ?? []).flatMap((row, i) =>
            row.map((_, j) => `cell_${String(i)}_${String(j)}`),
          )
        : [...Object.keys(node.parts ?? {}), ...(node.assetParts ?? [])];
    for (const part of parts) result[`${node.id}.${part}`] = REST;
  }
  return result;
}
