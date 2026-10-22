export * from "./ast.js";
export { checkCalls, freeVariables, referencedParams } from "./analysis.js";
export { compile, compileAst, type CompiledExpression, type CompileOptions } from "./compile.js";
export { inferDimension, type DimensionEnv } from "./dimensions.js";
export {
  CONTRACT_ERROR_CODES,
  EXTRA_ERROR_CODES,
  ExprError,
  type ExprErrorCode,
  type Result,
} from "./errors.js";
export { evaluate, evaluateOrThrow, type EvalLimits, type Scope } from "./evaluator.js";
export { FUNCTIONS } from "./functions/index.js";
export { MAX_DEPTH, MAX_EVAL_MS, MAX_STEPS } from "./limits.js";
export { parse, parseOrThrow } from "./parser.js";
export { printExpression } from "./printer.js";
export { tokenize, type Token } from "./tokenizer.js";
export { BASE_UNITS, DIMENSIONLESS, dimEquals, parseUnit, type Dim, type Unit } from "./units.js";
export {
  expandModelCalls,
  modelContextFrom,
  substituteVariable,
  type ModelContext,
  type ModelSource,
} from "./model-calls.js";
export {
  evalTextExpr,
  parseTextExpr,
  textBranches,
  textConditions,
  type TextExpr,
} from "./text-expr.js";
export {
  fillTemplate,
  templateSlots,
  templateSources,
  type TemplateSlot,
} from "./text-template.js";
