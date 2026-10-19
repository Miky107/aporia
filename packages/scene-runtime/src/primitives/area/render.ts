import { requireFrame, type Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import { sampleFunction } from "../../model/index.js";
import type { Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { closedPath } from "../shared/path.js";
import { toneColor } from "../shared/tones.js";
import { areaSpec, OFFSETS, type AreaSpec } from "./compute.js";

const EXACT_SAMPLES = 160;

const toPixels = (frame: Frame, points: readonly Sample[]): Sample[] =>
  points.map((p) => ({ x: frame.px(p.x), y: frame.py(p.y) }));

function rectangles(spec: AreaSpec, frame: Frame, offset: number): VNode[] {
  const [a, b] = spec.interval;
  const dx = (b - a) / spec.n;
  return Array.from({ length: spec.n }, (_, i) => {
    const x0 = a + i * dx;
    const sample = x0 + offset * dx;
    const top = frame.py(spec.upper(sample));
    const bottom = frame.py(spec.lower(sample));
    return h("rect", {
      x: frame.px(x0),
      y: Math.min(top, bottom),
      width: frame.px(x0 + dx) - frame.px(x0),
      height: Math.abs(bottom - top),
    });
  });
}

function trapezoids(spec: AreaSpec, frame: Frame): VNode[] {
  const [a, b] = spec.interval;
  const dx = (b - a) / spec.n;
  const cells = Array.from({ length: spec.n }, (_, i) => {
    const [x0, x1] = [a + i * dx, a + (i + 1) * dx];
    return closedPath(
      toPixels(frame, [
        { x: x0, y: spec.lower(x0) },
        { x: x0, y: spec.upper(x0) },
        { x: x1, y: spec.upper(x1) },
        { x: x1, y: spec.lower(x1) },
      ]),
    );
  });
  return [h("path", { d: cells.join("") })];
}

function region(spec: AreaSpec, frame: Frame): VNode[] {
  const xs = sampleFunction((x) => x, spec.interval, EXACT_SAMPLES).map((p) => p.x);
  const forward = xs.map((x) => ({ x, y: spec.upper(x) }));
  const backward = xs.toReversed().map((x) => ({ x, y: spec.lower(x) }));
  return [h("path", { d: closedPath(toPixels(frame, [...forward, ...backward])) })];
}

function shapes(spec: AreaSpec, frame: Frame): VNode[] {
  if (spec.method === "exact") return region(spec, frame);
  return spec.method === "trapezoid" ? trapezoids(spec, frame) : rectangles(spec, frame, OFFSETS[spec.method]);
}

/** Shaded region, or one rectangle / trapezoid per interval for a Riemann-style approximation. */
export function renderArea(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "area");
  const tone = toneColor(props["tone"], ["accent", "tension", "muted"], "accent");
  const attrs = { fill: tone, "fill-opacity": 0.18, stroke: tone, "stroke-width": 1, "stroke-linejoin": "round" };
  return [
    h("g", { "data-primitive": "area", "data-id": String(props["id"]), ...attrs, ...ctx.clip, ...ctx.motion }, shapes(areaSpec(props, ctx), frame)),
  ];
}
