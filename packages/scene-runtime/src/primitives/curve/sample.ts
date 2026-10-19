import { domainOf, requireFrame } from "../../frame/index.js";
import type { Fn, Sample } from "../../model/index.js";
import { expressionFunction, sampleFunction } from "../../model/index.js";
import { asNumber, asString, RenderError, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

const DEFAULT_SAMPLES = 200;
const MAX_SAMPLES = 2000;

/** The function a curve draws: the scene model for `of: "model"`, otherwise an expression in x. */
export function curveFunction(props: Props, ctx: RenderCtx): Fn {
  const of = asString(props["of"], "model");
  if (of !== "model") return ctx.memo(`fn:${of}`, () => expressionFunction(ctx.evalExpr)(of));
  if (!ctx.model.fn) throw new RenderError("the scene model is not a function");
  return ctx.model.fn;
}

/** Samples over the curve domain (own `domain` or the frame's x range); memoized per curve. */
export function curveSamples(props: Props, ctx: RenderCtx): readonly Sample[] {
  const domain = domainOf(props, requireFrame(ctx.frame, "curve"));
  const count = Math.min(Math.max(asNumber(props["samples"], DEFAULT_SAMPLES), 2), MAX_SAMPLES);
  const key = `samples:${asString(props["id"], "")}:${String(domain)}:${String(count)}`;
  return ctx.memo(key, () => sampleFunction(curveFunction(props, ctx), domain, count));
}
