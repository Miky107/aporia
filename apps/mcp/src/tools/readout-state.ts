import type { FigureVersion } from "../domain/types.js";
import { stateOf } from "../domain/figures.js";
import type { Shown } from "./figure-view.js";
import type { Readout } from "../shared/types.js";

const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Only param declarations become runtime params; model constants stay in the model. */
function renderedParams(spec: unknown, shown: Shown): Readonly<Record<string, number>> {
  const params = object(object(spec)["model"])["params"];
  const initial = Object.fromEntries(
    Object.entries(object(params)).flatMap(([key, decl]) => {
      const init = object(decl)["init"];
      return typeof init === "number" ? [[key, init]] : [];
    }),
  );
  return { ...initial, ...shown.set };
}

/** Never present a browser's last computation as current after its inputs changed. */
export function currentReportedReadouts(version: FigureVersion, shown: Shown): readonly Readout[] {
  const state = version.readoutState;
  if (!state || stateOf(version) !== "exploring" || state.presentation !== shown.presentation)
    return [];
  const params = renderedParams(version.spec, shown);
  if (Object.keys(params).length !== Object.keys(state.params).length) return [];
  if (!Object.entries(params).every(([key, value]) => state.params[key] === value)) return [];
  return version.readouts;
}
