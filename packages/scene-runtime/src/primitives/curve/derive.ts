import { RenderError, type Props } from "../../props/read.js";
import type { Sample } from "../../model/index.js";
import type { Derived, RenderCtx } from "../types.js";
import { curveSamples } from "./sample.js";

const signChanges = (values: readonly number[]): number =>
  values.filter((y, i) => {
    const next = values[i + 1];
    return y === 0 || (next !== undefined && y * next < 0);
  }).length;

const finiteYs = (samples: readonly Sample[]): number[] => samples.map((s) => s.y).filter(Number.isFinite);

/** max, min over the domain and the number of roots (sign changes or exact zeros of the samples). */
export function deriveCurve(props: Props, ctx: RenderCtx): Derived {
  const ys = finiteYs(curveSamples(props, ctx));
  if (ys.length === 0) throw new RenderError("curve has no finite values on its domain");
  return { max: Math.max(...ys), min: Math.min(...ys), zeros: signChanges(ys) };
}

export type Trend = "creciente" | "decreciente" | "constante" | "con subidas y bajadas";

/** Monotonicity of the samples in words, for the accessible description. */
export function trendOf(samples: readonly Sample[]): Trend {
  const ys = finiteYs(samples);
  const steps = ys.slice(1).map((y, i) => y - (ys[i] ?? y));
  if (steps.every((d) => d === 0)) return "constante";
  if (steps.every((d) => d >= 0)) return "creciente";
  return steps.every((d) => d <= 0) ? "decreciente" : "con subidas y bajadas";
}
