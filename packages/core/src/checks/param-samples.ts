import { evaluate, parse, type EvalLimits } from "../expression/index.js";
import { derivedSources } from "../scene/model-fields.js";
import type { CheckableModel } from "./types.js";

type ParamDecl = NonNullable<CheckableModel["params"]>[string];

/**
 * O(1) A declared param at sample fraction `t`: a constant as written, a driven one across its range (snapped to its
 * step), its init when it has no range or no fraction is asked for.
 */
function declaredAt(decl: ParamDecl, t: number | undefined): number | undefined {
  if (typeof decl === "number") return decl;
  if (typeof decl === "string") return undefined;
  if (decl.range === undefined || t === undefined) return decl.init;
  const [lo = 0, hi = lo] = decl.range;
  const raw = lo + (hi - lo) * t;
  const snapped =
    decl.step === undefined ? raw : lo + Math.round((raw - lo) / decl.step) * decl.step;
  return Math.min(Math.max(snapped, Math.min(lo, hi)), Math.max(lo, hi));
}

/**
 * O(P + D) The values `$name` takes at one sample of a check: every declared param at fraction `t` of its range (at its
 * init when `t` is undefined), then every derived expression evaluated from them in declaration order. Names the model
 * never declares stay absent, so a check on them still fails as an unknown parameter.
 */
export function paramSamples(
  model: CheckableModel,
  t: number | undefined,
  limits: EvalLimits,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, decl] of Object.entries(model.params ?? {})) {
    const value = declaredAt(decl, t);
    if (value !== undefined) out[name] = value;
  }
  for (const [name, source] of Object.entries(derivedSources(model.derived))) {
    const parsed = parse(source);
    const value = parsed.ok ? evaluate(parsed.value, { params: out }, limits) : parsed;
    if (value.ok) out[name] = value.value;
  }
  return out;
}
