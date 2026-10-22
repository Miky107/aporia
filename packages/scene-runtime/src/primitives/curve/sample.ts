import { requireFrame } from "../../frame/index.js";
import type { Fn, Sample } from "../../model/index.js";
import { expressionFunction, sampleFunction } from "../../model/index.js";
import { asNumber, asString, RenderError, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { refineSamples } from "./refine.js";

const DEFAULT_SAMPLES = 200;
const MAX_SAMPLES = 2000;

/** The function a curve draws: the scene model for `of: "model"`, otherwise an expression in x. */
export function curveFunction(props: Props, ctx: RenderCtx): Fn {
  const of = asString(props["of"], "model");
  if (of !== "model") return ctx.memo(`fn:${of}`, () => expressionFunction(ctx.evalExpr)(of));
  if (!ctx.model.fn) throw new RenderError("the scene model is not a function");
  return ctx.model.fn;
}

/** O(expression) One end of the domain: a number, or an expression of the params evaluated this frame. */
function domainEnd(value: unknown, ctx: RenderCtx): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return undefined;
  const end = ctx.evalExpr(value);
  if (!Number.isFinite(end))
    throw new RenderError(`curve domain end ${value} is not a finite number`);
  return end;
}

/** The curve's own `domain` (numbers or expressions of the params), else the frame's x range. */
export function curveDomain(props: Props, ctx: RenderCtx): readonly [number, number] {
  const frame = requireFrame(ctx.frame, "curve");
  const raw = props["domain"];
  if (!Array.isArray(raw)) return frame.x.range;
  const [from, to] = [domainEnd(raw[0], ctx), domainEnd(raw[1], ctx)];
  return from === undefined || to === undefined ? frame.x.range : [from, to];
}

/** Samples over the curve domain, refined around narrow extrema and steep steps; memoized per curve. */
export function curveSamples(props: Props, ctx: RenderCtx): readonly Sample[] {
  const domain = curveDomain(props, ctx);
  const count = Math.min(Math.max(asNumber(props["samples"], DEFAULT_SAMPLES), 2), MAX_SAMPLES);
  const key = `samples:${asString(props["id"], "")}:${String(domain)}:${String(count)}`;
  return ctx.memo(key, () => {
    const fn = curveFunction(props, ctx);
    return refineSamples(fn, sampleFunction(fn, domain, count));
  });
}
