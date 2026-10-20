import { isFiniteNumber, isRecord, RenderError } from "../../props/read.js";
import type { Sample } from "../../model/index.js";
import { sampleAt } from "../../simulation/index.js";
import type { Derived, RenderCtx } from "../types.js";

const REFERENCE = /^([a-z][a-z0-9_-]*)\.([A-Za-z_]\w*)$/;

/** `sim.<series>` at param `t` when the scene has one, else at the end of the horizon; throws when unknown. O(log steps). */
function simValue(series: string, ctx: RenderCtx): number {
  const trajectory = ctx.sim;
  if (!trajectory?.series[series]) throw new RenderError(`no simulation series sim.${series}`);
  const times = trajectory.series["t"];
  const t = ctx.params["t"] ?? times?.[times.length - 1] ?? 0;
  return sampleAt(trajectory, series, t);
}

/** A number, a derived ref (`r.value`) or an expression over the model and `$params`. */
export function resolveValue(value: unknown, ctx: RenderCtx): number {
  if (isFiniteNumber(value)) return value;
  if (typeof value !== "string") throw new RenderError("value must be a number, a derived reference or an expression");
  const ref = REFERENCE.exec(value);
  if (!ref) return ctx.evalExpr(value);
  const [, id = "", key = ""] = ref;
  if (id === "sim") return simValue(key, ctx);
  const found = ctx.derived.get(id)?.[key];
  if (typeof found !== "number") throw new RenderError(`no derived value ${value}`);
  return found;
}

/** A model point `{x, y}` whose coordinates may be expressions. */
export function resolvePoint(value: unknown, ctx: RenderCtx): Sample {
  if (!isRecord(value)) throw new RenderError("point must be {x, y}");
  return { x: resolveValue(value["x"], ctx), y: resolveValue(value["y"], ctx) };
}

/** A numeric derived entry, or `fallback` when absent or not a number (derived may also hold strings and arrays). */
export const derivedNumber = (derived: Derived, key: string, fallback = Number.NaN): number => {
  const value = derived[key];
  return typeof value === "number" ? value : fallback;
};
