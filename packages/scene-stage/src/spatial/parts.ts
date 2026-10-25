import { SpatialPanel } from "./panel.js";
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
import { stageRegions } from "../geometry/regions.js";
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
  readonly viewport: HTMLDivElement;
  panel: SpatialPanel;
  readonly canvas: HTMLCanvasElement;
  readonly renderer: ReturnType<typeof createWebGLRenderer>;
  readonly view: StageViewport;
  readonly interactive: boolean;
  readonly backdrop: boolean;
}
export function buildSpatialParts(input: SpatialInput): SpatialParts {
  const { stage, node, context } = input,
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
    const region = stageRegions(stage, context).find((region) => region.id === id)?.box ?? context,
      camera = createSpatialCamera(view, region.width / region.height),
      scene = createScene(props, graph.root, theme);
    const initial: SpatialPose = view.camera ??
      fitSpatialCamera(worldBounds([graph.root]), camera) ?? {
        position: [4, 3, 5],
        target: [0, 0, 0],
      };
    const { viewport, element, canvas } = panelElements(input, props.caption);
    const renderer = createWebGLRenderer(canvas);
    return {
      graph,
      camera,
      scene,
      initial,
      element,
      viewport,
      panel: new SpatialPanel({ x: 0, y: 0, width: context.width, height: context.height }),
      canvas,
      renderer,
      view,
      interactive: props.camera?.orbit !== false,
      backdrop: [props.axes, props.grid].includes(true),
    };
  } catch (error) {
    disposeGraph(graph);
    throw error;
  }
}

function panelElements(input: SpatialInput, caption: string | undefined) {
  const { host, stage, node } = input;
  const viewport = host.ownerDocument.createElement("div");
  viewport.style.cssText = "position:absolute;overflow:hidden;pointer-events:none";
  const element = host.ownerDocument.createElement("div"),
    canvas = host.ownerDocument.createElement("canvas");
  element.dataset["stageSpace"] = node.id;
  element.style.cssText = "position:absolute;pointer-events:auto;overflow:hidden";
  element.setAttribute("aria-label", node.label ?? caption ?? stage.spec.caption ?? "");
  element.setAttribute("role", "group");
  element.tabIndex = 0;
  canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
  element.append(canvas);
  viewport.append(element);
  return { viewport, element, canvas };
}
