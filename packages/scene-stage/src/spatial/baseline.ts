import type { CompiledStage, StageContext } from "../types.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
/** Definition-space values, without allocating a renderer or GPU resources. */
export function spatialBaseline(stage: CompiledStage, context: StageContext): MotionFrame {
  const frame: Record<string, MotionFrame[string]> = {};
  const evaluate = (v: unknown, fallback: number): number =>
    typeof v === "number"
      ? v
      : typeof v === "string"
        ? stage.evaluate(v, context.params)
        : fallback;
  const vector = (raw: unknown, fallback: number[]): number[] =>
    Array.isArray(raw) ? raw.map((v, i) => evaluate(v, fallback[i] ?? 0)) : fallback;
  const walk = (space: string, nodes: unknown): void => {
    if (!Array.isArray(nodes)) return;
    for (const raw of nodes) {
      const n = raw as Record<string, unknown>,
        id = String(n["id"]);
      const scale = n["scale"],
        r = vector(n["rotation"], [0, 0, 0]);
      frame[`${space}.${id}`] = {
        position: vector(n["position"], [0, 0, 0]),
        scale: Array.isArray(scale)
          ? vector(scale, [1, 1, 1])
          : (Array(3).fill(evaluate(scale, 1)) as number[]),
        rotation: r,
        opacity: 1,
        role: "",
        visible: n["visible"] === false ? 0 : 1,
      };
      walk(space, n["children"]);
    }
  };
  for (const node of stage.order)
    if (node.kind === "space3d") walk(node.id, node.scene?.["objects"]);
  for (const view of stage.spec.viewports ?? [])
    if (view.mode === "3d") {
      const camera = view.camera;
      if (!camera) continue;
      frame[`_camera.${view.id}`] = {
        position: camera.position,
        target: camera.target,
        ...(camera.quaternion ? { quaternion: camera.quaternion } : {}),
        ...(camera.distance === undefined ? {} : { distance: camera.distance }),
      };
    }
  return frame;
}
