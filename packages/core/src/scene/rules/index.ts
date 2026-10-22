import type { Rule } from "../violation.js";
import { codeLinesInRange, sandboxRunnable, space3dObjectsValid } from "./blocks.js";
import { bindingParamIsControl, bindingPropBindable, bindingTargetExists } from "./bindings.js";
import { modelExprParses, paramsDeclared, propExprParses } from "./expressions.js";
import { simulationBounded, simulationStepComplete } from "./engines.js";
import {
  claimGroundingComplete,
  claimTargetsExist,
  citationQuoteInSpan,
  generalBudget,
  probeNotInterpretive,
  ungroundedClaim,
} from "./grounding.js";
import {
  interactionIdUnique,
  interactionResolvesToParam,
  layoutRegionsResolve,
} from "./interactions.js";
import { illustrationRigResolves, illustrationWithinLimits } from "./figures.js";
import { calloutTargetsResolve } from "./callouts.js";
import { strictPrimitiveProps } from "./props.js";
import { toneWhenTones } from "./dynamic.js";
import { frameCompatible, markNeedsFrame, oneFrame, onReferencesFrame } from "./frames.js";
import { knownPrimitiveType, uniqueIds } from "./identity.js";
import {
  maxControls,
  maxPredictionOverlays,
  maxPrimitives,
  maxReadouts,
  maxTones,
} from "./limits.js";
import { probeValid } from "./probe.js";
import { controlRangeOrdered, tourFocusExists, underReferencesPrimitive } from "./structure.js";

/** Declarative composition rules (primitives/_catalog.yaml `rules` plus referential integrity). */
export const RULES: readonly Rule[] = [
  maxPrimitives,
  maxControls,
  maxReadouts,
  maxPredictionOverlays,
  maxTones,
  uniqueIds,
  knownPrimitiveType,
  oneFrame,
  markNeedsFrame,
  onReferencesFrame,
  frameCompatible,
  bindingParamIsControl,
  bindingTargetExists,
  bindingPropBindable,
  modelExprParses,
  propExprParses,
  paramsDeclared,
  controlRangeOrdered,
  tourFocusExists,
  underReferencesPrimitive,
  probeValid,
  strictPrimitiveProps,
  toneWhenTones,
  simulationBounded,
  simulationStepComplete,
  interactionIdUnique,
  interactionResolvesToParam,
  layoutRegionsResolve,
  ungroundedClaim,
  claimGroundingComplete,
  claimTargetsExist,
  citationQuoteInSpan,
  generalBudget,
  probeNotInterpretive,
  illustrationRigResolves,
  illustrationWithinLimits,
  calloutTargetsResolve,
  codeLinesInRange,
  sandboxRunnable,
  space3dObjectsValid,
];
