export { familyOf, primitiveInfo, type Catalog, type PrimitiveInfo } from "./catalog.js";
export { RULES } from "./rules/index.js";
export { focusableIds } from "./rules/structure.js";
export { ILLUSTRATION_LIMITS } from "./illustration-limits.js";
export { validateScene, type SceneValidation, type ValidateOptions } from "./validate.js";
export type { Rule, RuleEnv, SourceSpan, Violation } from "./violation.js";
export {
  derivedChips,
  derivedSource,
  derivedSources,
  tourSteps,
  type DerivedChip,
  type DerivedDecl,
  type TourStepDecl,
} from "./model-fields.js";

export { calloutPieces } from "./rules/callouts.js";
export {
  snapParameter,
  intersectParameterDomain,
  defaultParameterStep,
  type ParameterDomain,
} from "./parameter-domain.js";

export { normalizeQuaternion } from "./quaternion.js";
