import type { Bounds, CompiledStage, StageContext } from "../types.js";
import type { StageViewport } from "../schema.js";
export interface StageRegion {
  readonly id: string;
  readonly mode: "2d" | "3d";
  readonly box: Bounds;
  readonly definition?: StageViewport;
}
/** Layout boxes are independent of camera fitting and can safely size native panels. */
export function stageRegions(stage: CompiledStage, context: StageContext): StageRegion[] {
  if (!stage.spec.viewports?.length)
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
      },
    ];
  let top = 0;
  return stage.spec.viewports.map((view) => {
    const box =
      stage.spec.responsive && context.width < 480
        ? { x: 0, y: top, width: context.width, height: view.box[3] }
        : { x: view.box[0], y: view.box[1], width: view.box[2], height: view.box[3] };
    top += box.height + 16;
    return { id: view.id, mode: view.mode, box, definition: view };
  });
}
