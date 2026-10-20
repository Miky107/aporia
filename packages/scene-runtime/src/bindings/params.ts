import type { SceneSpec } from "@aporia/core";
import type { Params } from "../model/index.js";
import { isFiniteNumber } from "../props/read.js";
import type { SpecExtensions } from "../spec-extensions.js";

/**
 * Parameter values for one render: the control's lower bound (or 0) as default,
 * overridden by every finite number the caller passes.
 */
/** Only finite numbers are valid param values. */
export function numericParams(given: Readonly<Record<string, unknown>>): Params {
  return Object.fromEntries(Object.entries(given).filter((entry): entry is [string, number] => isFiniteNumber(entry[1])));
}

export function resolveParams(spec: SceneSpec, given: Readonly<Record<string, unknown>> = {}): Params {
  const control = spec.control;
  const defaults: Params = control ? { [control.param]: control.range?.[0] ?? 0 } : {};
  return { ...defaults, ...numericParams(given) };
}

/**
 * v2 defaults: the control's lower bound, then every declared `model.params` `init`, then the caller's finite values.
 * O(params).
 */
export function resolveParamsV2(spec: SceneSpec, ext: SpecExtensions, given: Readonly<Record<string, unknown>> = {}): Params {
  const inits = Object.fromEntries(Object.entries(ext.params).map(([name, decl]) => [name, decl.init]));
  return { ...resolveParams(spec), ...inits, ...numericParams(given) };
}
