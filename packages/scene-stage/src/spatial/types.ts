import type { Bounds, CompiledStage, Point, StageContext, ProjectionAnchor } from "../types.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
export interface StageSpatial {
  hasSpatial?(): boolean;
  baseline(): MotionFrame;
  restoreCamera?(id: string): void;
  update(context: StageContext): void;
  visibility(visible: boolean): void;
  project(
    space: string,
    object: string | undefined,
    point: readonly number[],
    anchor?: ProjectionAnchor,
  ): Point | undefined;
  frame(
    view: string,
    objects?: readonly string[],
    padding?: number,
  ): MotionFrame[string] | undefined;
  dispose(): void;
}
export interface SpatialCallbacks {
  repaint(): void;
  relinquish(id: string, properties?: readonly string[]): void;
  select(id: string): void;
  camera(id: string, pose: MotionFrame[string]): void;
  parameter(
    name: string,
    value: number,
    settled: boolean,
    piece?: { id: string; axis: "x" | "y" | "z"; position: readonly number[] },
  ): void;
}
export type SpatialFactory = (
  host: HTMLElement,
  stage: CompiledStage,
  context: StageContext,
  callbacks: SpatialCallbacks,
) => StageSpatial;
export type SpatialRegion = { id: string; box: Bounds };
