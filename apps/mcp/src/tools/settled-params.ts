import { stateOf } from "../domain/figures.js";
import type { FigureVersion } from "../domain/types.js";
import type { TrailStep } from "../shared/types.js";
import { setProblems } from "../scenes/display-state.js";

/** New valid numeric gestures supersede an earlier narrated set when this figure is reopened. */
export function settledParams(
  base: FigureVersion,
  trail: readonly TrailStep[] | undefined,
): Record<string, number> {
  if (trail === undefined || stateOf(base) !== "exploring") return {};
  const known = new Set(base.trail.map((step) => JSON.stringify(step)));
  const params: Record<string, number> = {};
  for (const step of trail) {
    if (
      known.has(JSON.stringify(step)) ||
      typeof step.value !== "number" ||
      !Number.isFinite(step.value)
    )
      continue;
    const change = { [step.control]: step.value };
    if (setProblems(base.spec, change, true).length === 0) params[step.control] = step.value;
  }
  return params;
}
