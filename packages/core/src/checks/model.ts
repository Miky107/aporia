import { expandModelCalls, modelContextFrom, parse, type Node } from "../expression/index.js";
import { DEFAULT_ALIASES, MODEL_VARIABLE, type CheckableModel, type CheckOptions } from "./types.js";

/** Parses a check expression and expands model shorthands; syntax errors come back as messages. */
export function prepare(
  source: string,
  model: CheckableModel,
  options: CheckOptions,
): { readonly ok: true; readonly ast: Node } | { readonly ok: false; readonly message: string } {
  const parsed = parse(source);
  if (!parsed.ok) return { ok: false, message: parsed.error.message };
  const context = modelContextFrom({
    expr: model.expr,
    domain: model.domain,
    variable: MODEL_VARIABLE,
    aliases: new Set(options.aliases ?? DEFAULT_ALIASES),
  });
  return { ok: true, ast: context ? expandModelCalls(parsed.value, context) : parsed.value };
}
