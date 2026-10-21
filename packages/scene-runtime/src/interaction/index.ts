export { controlsOfSpec, paramsRead, type SceneControl } from "./controls.js";
export { interactionsFromSpec, type LegacyControl } from "./alias.js";
export { InteractionError, type InteractionErrorCode } from "./errors.js";
export { AS_TEST_TYPE, KINDS, MAX_DRAW_POINTS, testTypeOf, type KindDef } from "./kinds.js";
export { createInteractionRuntime } from "./runtime.js";
export type {
  EvidenceEvent,
  EvidenceValue,
  InteractionHost,
  InteractionRuntime,
  TestType,
} from "./types.js";
