import type { SceneSpec } from "../contracts.js";
import type { Catalog } from "./catalog.js";
import { RULES } from "./rules/index.js";
import type { Rule, RuleEnv, SourceSpan, Violation } from "./violation.js";

export interface SceneValidation {
  readonly ok: boolean;
  readonly violations: readonly Violation[];
}

export interface ValidateOptions {
  readonly rules?: readonly Rule[];
  readonly sources?: readonly SourceSpan[];
  readonly facts?: readonly { readonly id: string }[];
}

/** Runs every composition rule against the spec. Pure; the catalog is injected. */
export function validateScene(spec: SceneSpec, catalog: Catalog, options: ValidateOptions = {}): SceneValidation {
  const env: RuleEnv = {
    catalog,
    ...(options.sources ? { sources: options.sources } : {}),
    ...(options.facts ? { facts: options.facts } : {}),
  };
  const violations = (options.rules ?? RULES).flatMap((rule) => rule.check(spec, env));
  return { ok: violations.length === 0, violations };
}
