import type { StageViewport } from "../schema.js";
import type { Bounds, CompiledStage, Matrix2, StageContext } from "../types.js";

export interface Viewport {
  readonly id: string;
  readonly mode: "2d" | "3d";
  readonly box: Bounds;
  readonly matrix: Matrix2;
}
/** Each viewport has its own camera; narrow compositions stack without scaling text. */
export function stageViewports(stage: CompiledStage, context: StageContext): Viewport[] {
  const views = stage.spec.viewports;
  if (!views?.length)
    return [
      {
        id: "main",
        mode: "2d",
        box: {
          x: 0,
          y: 0,
          width: stage.spec.responsive ? context.width : stage.spec.viewBox[0],
          height: context.height,
        },
        matrix: [1, 0, 0, 1, 0, 0],
      },
    ];
  let top = 0;
  return views.map((view) => {
    const narrow = stage.spec.responsive && context.width < 480;
    const box = narrow
      ? { x: 0, y: top, width: context.width, height: view.box[3] }
      : { x: view.box[0], y: view.box[1], width: view.box[2], height: view.box[3] };
    top += box.height + 16;
    return { id: view.id, mode: view.mode, box, matrix: cameraMatrix(view, box, context) };
  });
}
function cameraMatrix(view: StageViewport, box: Bounds, context: StageContext): Matrix2 {
  const camera = context.cameras?.[view.id],
    center = camera?.center ?? view.center;
  const scale = camera?.scale ?? view.scale;
  return [
    scale,
    0,
    0,
    scale,
    box.x + box.width / 2 - center[0] * scale,
    box.y + box.height / 2 - center[1] * scale,
  ];
}
export function nodeViewport(stage: CompiledStage, id: string): string {
  let node = stage.byId.get(id);
  while (node) {
    if (node.viewport) return node.viewport;
    node = stage.byId.get(node.parent ?? node.coordinates ?? "");
  }
  return stage.spec.viewports?.[0]?.id ?? "main";
}
export function fit2d(
  box: Bounds,
  viewport: Bounds,
  margin = 24,
): {
  center: readonly [number, number];
  scale: number;
} {
  if (!Number.isFinite(margin) || margin < 0) throw new Error("invalid camera margin");
  const scale = Math.min(
    Math.max(1, viewport.width - margin * 2) / Math.max(1e-6, box.width),
    Math.max(1, viewport.height - margin * 2) / Math.max(1e-6, box.height),
  );
  return { center: [box.x + box.width / 2, box.y + box.height / 2], scale };
}
