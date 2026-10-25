import { resolveStage } from "../resolve/index.js";
import { resolvePoses, clockContext } from "../resolve/poses.js";
import { SpatialView } from "./view.js";
import type { SpatialFactory } from "./types.js";
import { nodeViewport } from "../geometry/viewports.js";
export * from "./camera.js";
export type * from "./types.js";
/** One retained WebGL view per region; no frame loop runs for an idle scene. */
export const mountStageSpatial: SpatialFactory = (host, stage, context, callbacks) => {
  const spaces = stage.order.filter((n) => n.kind === "space3d" && !n.definition),
    regions = new Set<string>();
  for (const node of spaces) {
    const id = nodeViewport(stage, node.id);
    if (regions.has(id)) throw new Error("each spatial composition requires its own viewport");
    regions.add(id);
  }
  const views = new Map<string, SpatialView>();
  try {
    for (const node of spaces)
      views.set(node.id, new SpatialView({ host, stage, node, context }, callbacks));
  } catch (error) {
    views.forEach((v) => {
      v.dispose();
    });
    throw error;
  }
  return {
    hasSpatial: () => [...views.values()].some((view) => view.hasSpatial()),
    baseline: () =>
      Object.fromEntries([...views.values()].flatMap((v) => Object.entries(v.baseline()))),
    restoreCamera: (id) => {
      views.forEach((view, space) => {
        if (nodeViewport(stage, space) === id) view.restoreCamera();
      });
    },
    update: (c) => {
      const poses = resolvePoses(stage, c);
      const context = clockContext(stage, c, poses);
      const resolved = new Map(resolveStage(stage, context).map((node) => [node.source.id, node]));
      views.forEach((v, id) => {
        v.update(context, poses.get(id), resolved.get(id)?.transform);
      });
    },
    project: (space, id, point, anchor) => views.get(space)?.project(id, point, anchor),
    frame: (view, objects, padding = 1.15) =>
      [...views.entries()]
        .find(([id]) => nodeViewport(stage, id) === view)?.[1]
        .frame(objects, padding),
    visibility: (visible) => {
      views.forEach((v) => {
        v.visibility(visible);
      });
    },
    dispose: () => {
      views.forEach((v) => {
        v.dispose();
      });
      views.clear();
    },
  };
};
