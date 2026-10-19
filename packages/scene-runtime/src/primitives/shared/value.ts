import { isFiniteNumber, isRecord, RenderError } from "../../props/read.js";
import type { Sample } from "../../model/index.js";
import type { RenderCtx } from "../types.js";

const REFERENCE = /^([a-z][a-z0-9_-]*)\.([A-Za-z_]\w*)$/;

/** A number, a derived ref (`r.value`) or an expression over the model and `$params`. */
export function resolveValue(value: unknown, ctx: RenderCtx): number {
  if (isFiniteNumber(value)) return value;
  if (typeof value !== "string") throw new RenderError("value must be a number, a derived reference or an expression");
  const ref = REFERENCE.exec(value);
  if (!ref) return ctx.evalExpr(value);
  const [, id = "", key = ""] = ref;
  const found = ctx.derived.get(id)?.[key];
  if (found === undefined) throw new RenderError(`no derived value ${value}`);
  return found;
}

/** A model point `{x, y}` whose coordinates may be expressions. */
export function resolvePoint(value: unknown, ctx: RenderCtx): Sample {
  if (!isRecord(value)) throw new RenderError("point must be {x, y}");
  return { x: resolveValue(value["x"], ctx), y: resolveValue(value["y"], ctx) };
}
