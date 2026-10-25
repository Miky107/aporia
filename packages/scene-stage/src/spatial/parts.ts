import { Space3dPropsSchema } from "@aporia/core/generated";
import {
  createGraph,
  disposeGraph,
  createScene,
  createWebGLRenderer,
  worldBounds,
} from "@aporia/scene-3d/kernel";
import type { CompiledStage, StageContext } from "../types.js";
import type { StageNode, StageViewport } from "../schema.js";
import { nodeViewport } from "../geometry/viewports.js";
import { createSpatialCamera, fitSpatialCamera, type SpatialPose } from "./camera.js";
export interface SpatialInput {
  host: HTMLElement;
  stage: CompiledStage;
  node: StageNode;
  context: StageContext;
}
/** Allocate off-screen first. A failed renderer cannot leave half a view or retained geometry. */
export interface SpatialParts {
  readonly graph: ReturnType<typeof createGraph>;
  readonly camera: ReturnType<typeof createSpatialCamera>;
  readonly scene: ReturnType<typeof createScene>;
  readonly initial: SpatialPose;
  readonly element: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
  readonly renderer: ReturnType<typeof createWebGLRenderer>;
  readonly view: StageViewport;
  readonly interactive: boolean;
}
export function buildSpatialParts(input: SpatialInput): SpatialParts {
  const { host, stage, node, context } = input,
    id = nodeViewport(stage, node.id),
    props = Space3dPropsSchema.parse(node.scene);
  const view: StageViewport = stage.spec.viewports?.find((v) => v.id === id) ?? {
    id,
    box: [0, 0, context.width, context.height],
    mode: "3d",
    center: [0, 0],
    scale: 1,
    projection: "perspective",
  };
  const theme = { dark: context.theme.mode === "dark", ...context.theme };
  const graph = createGraph(props, { ...context.params, stageTime: context.time ?? 0 }, theme);
  try {
    const camera = createSpatialCamera(view, context.width / context.height),
      scene = createScene(props, graph.root, theme);
    const initial: SpatialPose = view.camera ??
      fitSpatialCamera(worldBounds([graph.root]), camera) ?? {
        position: [4, 3, 5],
        target: [0, 0, 0],
      };
    const element = host.ownerDocument.createElement("div"),
      canvas = host.ownerDocument.createElement("canvas");
    element.dataset["stageSpace"] = node.id;
    element.style.cssText = "position:absolute;pointer-events:auto;overflow:hidden";
    element.setAttribute("aria-label", node.label ?? props.caption ?? node.id);
    element.setAttribute("role", "group");
    element.tabIndex = 0;
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    element.append(canvas);
    const renderer = createWebGLRenderer(canvas);
    return {
      graph,
      camera,
      scene,
      initial,
      element,
      canvas,
      renderer,
      view,
      interactive: props.camera?.orbit !== false,
    };
  } catch (error) {
    disposeGraph(graph);
    throw error;
  }
}
