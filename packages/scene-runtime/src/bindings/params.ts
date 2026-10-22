import type { Params } from "../model/index.js";
import { isFiniteNumber } from "../props/read.js";
import type { SpecExtensions } from "../spec-extensions.js";

/** Only finite numbers are valid param values. */
export function numericParams(given: Readonly<Record<string, unknown>>): Params {
  return Object.fromEntries(
    Object.entries(given).filter((entry): entry is [string, number] => isFiniteNumber(entry[1])),
  );
}

/** O(params) Param values for one render: every declared `model.params` `init`, overridden by the caller's finite values. */
export function resolveParams(
  ext: SpecExtensions,
  given: Readonly<Record<string, unknown>> = {},
): Params {
  const inits = Object.fromEntries(
    Object.entries(ext.params).map(([name, decl]) => [name, decl.init]),
  );
  const presentation = ext.presentation;
  const initial = presentation?.states[presentation.initial]?.params ?? {};
  return { ...inits, ...initial, ...numericParams(given) };
}
