import { framingBounds } from "./framing.js";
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
  if (!views?.length) return [mainViewport(stage, context)];
  let top = 0;
  return views.map((view) => {
    const narrow = stage.spec.responsive && context.width < 480;
    const box = narrow
      ? { x: 0, y: top, width: context.width, height: view.box[3] }
      : { x: view.box[0], y: view.box[1], width: view.box[2], height: view.box[3] };
    top += box.height + 16;
    return {
      id: view.id,
      mode: view.mode,
      box,
      matrix:
        view.mode === "3d" ? [1, 0, 0, 1, box.x, box.y] : cameraMatrix(view, box, context, stage),
    };
  });
}
function cameraMatrix(
  view: StageViewport,
  box: Bounds,
  context: StageContext,
  stage: CompiledStage,
): Matrix2 {
  const { center, scale } = viewportCamera(stage, view, box, context);
  return [
    scale,
    0,
    0,
    scale,
    box.x + box.width / 2 - (center[0] ?? 0) * scale,
    box.y + box.height / 2 - (center[1] ?? 0) * scale,
  ];
}
function mainViewport(stage: CompiledStage, context: StageContext): Viewport {
  const box = {
    x: 0,
    y: 0,
    width: stage.spec.responsive ? context.width : stage.spec.viewBox[0],
    height: context.height,
  };
  const view: StageViewport = {
    id: "main",
    mode: "2d",
    box: [0, 0, box.width, box.height],
    center: [box.width / 2, box.height / 2],
    scale: 1,
    projection: "orthographic",
  };
  return {
    id: "main",
    mode: "2d",
    box,
    matrix:
      view.mode === "3d" ? [1, 0, 0, 1, box.x, box.y] : cameraMatrix(view, box, context, stage),
  };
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

export function viewportCamera(
  stage: CompiledStage,
  view: StageViewport,
  box: Bounds,
  context: StageContext,
): { center: readonly number[]; scale: number } {
  const camera = context.cameras?.[view.id] ?? fittedCamera(stage, view, box, context);
  const pose = context.pose?.[`_camera.${view.id}`];
  const center = Array.isArray(pose?.["value"])
    ? (pose["value"] as readonly number[])
    : camera.center;
  const scale = Number(pose?.["scaleX"] ?? camera.scale);
  assertCamera(center, scale);
  return { center, scale };
}
function assertCamera(center: readonly number[], scale: number): void {
  if (
    center.length !== 2 ||
    center.some((v) => !Number.isFinite(v)) ||
    !Number.isFinite(scale) ||
    scale <= 0
  )
    throw new Error("invalid stage camera");
}

/** A one-shot pose; viewport.fit uses the same measurement continuously. */
export function frame2d(
  stage: CompiledStage,
  context: StageContext,
  request: { view: string; objects: readonly string[]; margin?: number },
): { value: readonly number[]; scaleX: number } | undefined {
  const view = stageViewports(stage, context).find((v) => v.id === request.view && v.mode === "2d");
  const box = view && framingBounds(stage, context, request.objects);
  if (!view || !box) return undefined;
  const camera = fit2d(box, view.box, request.margin);
  return { value: camera.center, scaleX: camera.scale };
}

function fittedCamera(
  stage: CompiledStage,
  view: StageViewport,
  box: Bounds,
  context: StageContext,
) {
  const fitted = view.fit && framingBounds(stage, context, view.fit.objects);
  return fitted ? fit2d(fitted, box, view.fit?.margin) : { center: view.center, scale: view.scale };
}
