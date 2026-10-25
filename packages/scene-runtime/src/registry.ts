import type { PrimitiveDef } from "./primitives/types.js";

/** Loads one primitive's renderer. Each loader is a dynamic import, so every renderer is a chunk of its own. */
export type RendererLoader = () => Promise<PrimitiveDef>;

/** Catalog: primitive type -> loader of its renderer. Add a primitive by adding one line. */
export const PRIMITIVE_RENDERERS: Readonly<Record<string, RendererLoader>> = {
  axes: () => import("./primitives/axes/index.js").then((m) => m.axes),
  "number-line": () => import("./primitives/number-line/index.js").then((m) => m.numberLine),
  curve: () => import("./primitives/curve/index.js").then((m) => m.curve),
  area: () => import("./primitives/area/index.js").then((m) => m.area),
  point: () => import("./primitives/point/index.js").then((m) => m.point),
  segment: () => import("./primitives/segment/index.js").then((m) => m.segment),
  "label-readout": () => import("./primitives/label-readout/index.js").then((m) => m.labelReadout),
  "prediction-overlay": () =>
    import("./primitives/prediction-overlay/index.js").then((m) => m.predictionOverlay),
  table: () => import("./primitives/table/index.js").then((m) => m.table),
  timeline: () => import("./primitives/timeline/index.js").then((m) => m.timeline),
  "text-frame": () => import("./primitives/text-frame/index.js").then((m) => m.textFrame),
  "annotated-text": () =>
    import("./primitives/annotated-text/index.js").then((m) => m.annotatedText),
  "argument-map": () => import("./primitives/argument-map/index.js").then((m) => m.argumentMap),
  bar: () => import("./primitives/bar/index.js").then((m) => m.bar),
  scatter: () => import("./primitives/scatter/index.js").then((m) => m.scatter),
  grid: () => import("./primitives/grid/index.js").then((m) => m.grid),
  "matrix-heat": () => import("./primitives/matrix-heat/index.js").then((m) => m.matrixHeat),
  highlight: () => import("./primitives/highlight/index.js").then((m) => m.highlight),
  tree: () => import("./primitives/tree/index.js").then((m) => m.tree),
  vector: () => import("./primitives/vector/index.js").then((m) => m.vector),
  "graph-nodes": () => import("./primitives/graph-nodes/index.js").then((m) => m.graphNodes),
  "state-machine": () => import("./primitives/state-machine/index.js").then((m) => m.stateMachine),
  shape: () => import("./primitives/shape/index.js").then((m) => m.shape),
  "particle-flow": () => import("./primitives/particle-flow/index.js").then((m) => m.particleFlow),
  "parts-map": () => import("./primitives/parts-map/index.js").then((m) => m.partsMap),
  assembly: () => import("./primitives/assembly/index.js").then((m) => m.assembly),
  "sketch-layer": () => import("./primitives/sketch-layer/index.js").then((m) => m.sketchLayer),
  code: () => import("./primitives/code/index.js").then((m) => m.code),
  space3d: () => import("./primitives/space3d/index.js").then((m) => m.space3d),
  stage: () => import("./primitives/stage/index.js").then((m) => m.stage),
  sandbox: () => import("./primitives/sandbox/index.js").then((m) => m.sandbox),
  illustration: () => import("./primitives/illustration/index.js").then((m) => m.illustration),
  callouts: () => import("./primitives/callouts/index.js").then((m) => m.callouts),
};
