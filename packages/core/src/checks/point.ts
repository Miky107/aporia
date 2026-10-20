import { evaluate, parse, type Result } from "../expression/index.js";
import { CHECK_LIMITS, DEFAULT_TOLERANCE, MODEL_VARIABLE, type CheckableModel, type CheckOptions, type CheckResult, type CheckSpec } from "./types.js";

const result = (index: number, ok: boolean, message: string, errorCode?: CheckResult["errorCode"]): CheckResult => ({
  index, kind: "point", ok, message, ...(errorCode ? { errorCode } : {}),
});

/** `at` keys: the model variable becomes a variable, anything else a `$param`. */
function splitScope(at: Readonly<Record<string, number>>): {
  vars: Record<string, number>;
  params: Record<string, number>;
} {
  const entries = Object.entries(at);
  return {
    vars: Object.fromEntries(entries.filter(([k]) => k === MODEL_VARIABLE)),
    params: Object.fromEntries(entries.filter(([k]) => k !== MODEL_VARIABLE)),
  };
}

const EXPECT_KEYS: ReadonlySet<string> = new Set(["y"]);

/** `{at: {x: 1}, expect: {y: 1}, tol}`: the model expression at `at` must equal `expect.y` within `tol`. */
/** The model expression at `at`, parsed and evaluated under the check limits. */
function valueAt(expr: string, at: Readonly<Record<string, number>>, options: CheckOptions): Result<number> {
  const parsed = parse(expr);
  return parsed.ok ? evaluate(parsed.value, splitScope(at), options.limits ?? CHECK_LIMITS) : parsed;
}

export function checkPoint(index: number, check: CheckSpec, model: CheckableModel, options: CheckOptions = {}): CheckResult {
  const expectations = Object.entries(check.expect ?? {});
  const unsupported = expectations.find(([key]) => !EXPECT_KEYS.has(key));
  if (model.expr === undefined) return result(index, false, "point check needs model.expr");
  if (unsupported) return result(index, false, `unsupported expectation '${unsupported[0]}' (only y)`);
  const evaluated = valueAt(model.expr, check.at ?? {}, options);
  if (!evaluated.ok) return result(index, false, evaluated.error.message, evaluated.error.code);
  const tol = check.tol ?? DEFAULT_TOLERANCE;
  const failing = expectations.find(([, expected]) => Math.abs(evaluated.value - expected) > tol);
  return failing
    ? result(index, false, `expected y=${String(failing[1])}, got ${String(evaluated.value)} (tol ${String(tol)})`)
    : result(index, true, `y=${String(evaluated.value)}`);
}
