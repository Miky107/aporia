import { CALCULUS } from "./calculus.js";
import { ELEMENTARY } from "./elementary.js";
import { PROBABILITY } from "./probability.js";
import type { FunctionDef, FunctionTable } from "./types.js";
import { VECTOR } from "./vector.js";

/** The allowlist of expression.yaml `functions`; anything else is rejected. */
export const FUNCTIONS: FunctionTable = { ...ELEMENTARY, ...CALCULUS, ...PROBABILITY, ...VECTOR };

export const lookupFunction = (name: string): FunctionDef | undefined =>
  Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;

export type { BinderFunction, DimRule, FunctionDef, ScalarFunction } from "./types.js";
