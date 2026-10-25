export { nativeGestureParams } from "./interaction/native-gestures.js";
export {
  displayProblemsAsync,
  renderScene,
  renderSceneAsync,
  type RenderOptions,
  type RenderResult,
} from "./render.js";
export { controlsOf } from "./scene/visible.js";
export {
  createSceneInstance,
  displayProblems,
  displayReport,
  type SceneInstance,
  type DisplayCheckOptions,
  type DisplayProblem,
  type DisplayProblemCode,
  type DisplayReport,
  type Sweep,
} from "./scene/index.js";
export { PRIMITIVE_RENDERERS, type RendererLoader } from "./registry.js";
export { loadAllRenderers, preloadRenderers } from "./renderers.js";
export {
  toSvgString,
  patch,
  applyPatch,
  h,
  type PatchOp,
  type Path,
  type VNode,
  type Attrs,
} from "./vdom/index.js";
export type { Degradation, Rung } from "./degrade/index.js";
export type { LiveRegion } from "./paint.js";
export type {
  Derived,
  DerivedValue,
  PrimitiveDef,
  RenderCtx,
  RendererMap,
} from "./primitives/index.js";
export { RenderError } from "./props/read.js";
export {
  fillText,
  resolveDynamicProps,
  resolveToneWhen,
  toneWhenOf,
  type DynamicCtx,
  type ToneWhen,
} from "./props/dynamic.js";
export {
  type SceneControl,
  createInteractionRuntime,
  InteractionError,
  type InteractionEvent,
  type InteractionRuntime,
} from "./interaction/index.js";
export {
  EXTERNAL_TYPES,
  isExternalType,
  type ExternalSlot,
  type ExternalType,
} from "./scene/externals.js";
export { MESSAGES, type MessageKey } from "./i18n/messages.js";
export {
  runSimulation,
  sampleAt,
  createSimulationCache,
  type Trajectory,
  type SimulationCache,
} from "./simulation/index.js";
export { computeRegions, placeLabels, type Box } from "./layout/index.js";
export type {
  SpecExtensions,
  SimulationSpec,
  InteractionSpec,
  LayoutSpec,
} from "./spec-extensions.js";

export {
  presentationOf,
  presentationState,
  presentationProblems,
  targetExists,
  type Presentation,
  type PresentationState,
  type CameraCue,
} from "./presentation/index.js";

export {
  createMotion,
  interpolate,
  samplePath,
  type Motion,
  type Timeline,
  type MotionClock,
} from "./motion/index.js";
