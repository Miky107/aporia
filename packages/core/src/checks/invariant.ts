import {
  evaluate,
  freeVariables,
  type EvalLimits,
  type Node,
  type Scope,
} from "../expression/index.js";
import { prepare } from "./model.js";
import { paramSamples } from "./param-samples.js";
import {
  CHECK_LIMITS,
  DEFAULT_TOLERANCE,
  MODEL_VARIABLE,
  type CheckableModel,
  type CheckOptions,
  type CheckResult,
  type CheckSpec,
} from "./types.js";

/** Free names other than the model variable take these values, one sample per index. */
const PARAM_SAMPLES: readonly number[] = [1, 2, 3, 4, 8, 16, 32];
const DOMAIN_FRACTIONS: readonly number[] = [0, 0.25, 0.5, 0.75, 1, 0.1, 0.9];

type Comparison = (left: number, right: number, tol: number) => boolean;

/** Tolerance only ever relaxes the claim: `<=` allows `tol` of slack, `==` is a band. */
const COMPARISONS: Readonly<Record<string, Comparison>> = {
  "<=": (l, r, tol) => l <= r + tol,
  "<": (l, r) => l < r,
  ">=": (l, r, tol) => l >= r - tol,
  ">": (l, r) => l > r,
  "==": (l, r, tol) => Math.abs(l - r) <= tol,
  "!=": (l, r, tol) => Math.abs(l - r) > tol,
};

/** Free names take the fixed samples; a `$name` the model declares takes its range (or value) at the same fraction. */
function sampleScope(
  names: readonly string[],
  k: number,
  model: CheckableModel,
  limits: EvalLimits,
): Scope {
  const fraction = DOMAIN_FRACTIONS[k] ?? 0.5;
  const lo = model.domain?.[0] ?? 0;
  const hi = model.domain?.[1] ?? 1;
  const point = lo + (hi - lo) * fraction;
  const sample = PARAM_SAMPLES[k] ?? 1;
  const values = Object.fromEntries(
    names.map((name) => [name, name === MODEL_VARIABLE ? point : sample]),
  );
  return { vars: values, params: { ...paramSamples(model, fraction, limits), ...values } };
}

interface Verdict {
  readonly ok: boolean;
  readonly message: string;
  readonly code?: CheckResult["errorCode"];
}

const comparisonOf = (ast: Node): Comparison | undefined =>
  ast.kind === "binary" && Object.hasOwn(COMPARISONS, ast.op) ? COMPARISONS[ast.op] : undefined;

/** Evaluates the claim once; a top-level comparison honours the tolerance. */
function holdsAt(ast: Node, scope: Scope, tol: number, limits: EvalLimits): Verdict {
  const compare = comparisonOf(ast);
  const sides = ast.kind === "binary" && compare ? [ast.left, ast.right] : [ast];
  const values = sides.map((side) => evaluate(side, scope, limits));
  const [failure] = values.flatMap((v) => (v.ok ? [] : [v.error]));
  if (failure) return { ok: false, message: failure.message, code: failure.code };
  const [left = Number.NaN, right] = values.map((v) => (v.ok ? v.value : Number.NaN));
  const ok = compare && right !== undefined ? compare(left, right, tol) : left !== 0;
  return {
    ok,
    message: `lhs=${String(left)}${right === undefined ? "" : ` rhs=${String(right)}`}`,
  };
}

const outcome = (
  index: number,
  ok: boolean,
  message: string,
  errorCode?: CheckResult["errorCode"],
): CheckResult => ({
  index,
  kind: "invariant",
  ok,
  message,
  ...(errorCode ? { errorCode } : {}),
});

/** `{invariant: "riemann_left(n) <= integral"}`: must hold at every sample of its free variables. */
export function checkInvariant(
  index: number,
  check: CheckSpec,
  model: CheckableModel,
  options: CheckOptions,
): CheckResult {
  const prepared = prepare(check.invariant ?? "", model, options);
  if (!prepared.ok) return outcome(index, false, prepared.message, "syntax");
  const names = freeVariables(prepared.ast);
  const tol = check.tol ?? DEFAULT_TOLERANCE;
  const limits = options.limits ?? CHECK_LIMITS;
  for (let k = 0; k < PARAM_SAMPLES.length; k += 1) {
    const verdict = holdsAt(prepared.ast, sampleScope(names, k, model, limits), tol, limits);
    if (!verdict.ok)
      return outcome(
        index,
        false,
        `fails at sample ${String(k)}: ${verdict.message}`,
        verdict.code,
      );
  }
  return outcome(index, true, `holds at ${String(PARAM_SAMPLES.length)} samples`);
}
