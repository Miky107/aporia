import type { SceneSpec } from "@aporia/core";
import type { Params } from "../model/index.js";
import { isFiniteNumber } from "../props/read.js";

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
