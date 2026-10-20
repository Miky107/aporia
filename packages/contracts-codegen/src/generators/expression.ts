import { exportConst, unionType } from "../emit/literal.js";
import { asArray, asRecord } from "../schema/types.js";
import type { Generator } from "./types.js";

const TYPES = `export interface ExpressionFunction {
  readonly name: ExpressionFunctionName;
  readonly arity: number;
  /** Domain restriction, e.g. "x > 0". */
  readonly domain?: string;
  readonly signature?: string;
  readonly note?: string;
  /** Numeric method used to evaluate (integral, derivative). */
  readonly numeric?: Readonly<Record<string, string | number>>;
}

export interface ExpressionUnits {
  readonly base: readonly string[];
  readonly derived: Readonly<Record<string, string>>;
  readonly dimensionalCheck: boolean;
}

export interface ExpressionLimits {
  readonly maxDepth: number;
  readonly maxEvalMs: number;
  readonly maxSteps: number;
  readonly errors: readonly ExpressionError[];
}

export interface ExpressionSyntax {
  readonly version: number;
  readonly paramPrefix: string;
  readonly unitQuote: string;
}
`;

export const expressionGenerator: Generator = {
  file: "expression.ts",
  generate: (ctx) => {
    const doc = asRecord(ctx.load("schemas/expression.yaml"), "expression.yaml");
    const functions = asArray(doc["functions"], "functions").map((f) => asRecord(f, "function"));
    const limits = asRecord(doc["limits"], "limits");
    const names = functions.map((f) => String(f["name"]));
    const arity = Object.fromEntries(functions.map((f) => [String(f["name"]), f["arity"]]));
    return [
      `export type ExpressionFunctionName = ${unionType(names)};`,
      `export type ExpressionError = ${unionType(asArray(limits["errors"], "errors").map(String))};\n`,
      TYPES,
      exportConst("EXPRESSION_SYNTAX", "ExpressionSyntax", {
        version: doc["version"],
        paramPrefix: doc["paramPrefix"],
        unitQuote: doc["unitQuote"],
      }),
      "/** Allowed functions, in contract order. */",
      exportConst("EXPRESSION_FUNCTIONS", "readonly ExpressionFunction[]", functions),
      "/** Arity per allowed function name. */",
      exportConst("EXPRESSION_ARITY", "Readonly<Record<ExpressionFunctionName, number>>", arity),
      exportConst("EXPRESSION_UNITS", "ExpressionUnits", doc["units"]),
      exportConst("EXPRESSION_LIMITS", "ExpressionLimits", limits),
    ].join("\n");
  },
};
