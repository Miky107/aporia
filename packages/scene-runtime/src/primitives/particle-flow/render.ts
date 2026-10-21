import { requireFrame, type Frame } from "../../frame/index.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { optionsOf, type ParticleOptions } from "./options.js";
import { fillVelocities, makePool, seedPositions, type Pool } from "./pool.js";

/** Model time spanned by one trail: the head sits at seed + velocity * TRAIL_TIME (a first-order step). */
const TRAIL_TIME = 0.2;
const DOT_RADIUS = 1.6;
const TRAIL_WIDTH = 1;
const TRAIL_OPACITY = 0.35;

/** Element of a typed array; every index read here is below the pool count. */
const at = (values: Float32Array, index: number): number => values[index] ?? 0;
const fmt = (value: number): string => value.toFixed(2);

/** One dot per particle at its current position. The motion attributes apply to the dots only. */
function dotNodes(pool: Pool, frame: Frame, fill: string, ctx: RenderCtx): VNode[] {
  const nodes: VNode[] = [];
  for (let i = 0; i < pool.count; i++) {
    nodes.push(
      h("circle", {
        cx: frame.px(at(pool.x, i)),
        cy: frame.py(at(pool.y, i)),
        r: DOT_RADIUS,
        fill,
        ...ctx.motion,
      }),
    );
  }
  return nodes;
}

/** A single path with one segment per particle: from its seeded position to the head of its first-order step. */
function trailPath(pool: Pool, frame: Frame): string {
  let d = "";
  for (let i = 0; i < pool.count; i++) {
    const x = at(pool.x, i);
    const y = at(pool.y, i);
    const headX = x + at(pool.vx, i) * TRAIL_TIME;
    const headY = y + at(pool.vy, i) * TRAIL_TIME;
    d += `M${fmt(frame.px(x))} ${fmt(frame.py(y))}L${fmt(frame.px(headX))} ${fmt(frame.py(headY))}`;
  }
  return d;
}

/** The marks of one render: dots at the seeds, plus trails unless reduced motion is requested. */
function particleNodes(pool: Pool, frame: Frame, opts: ParticleOptions, ctx: RenderCtx): VNode[] {
  if (ctx.reducedMotion) return dotNodes(pool, frame, opts.fill, ctx);
  fillVelocities(pool, opts.field, opts.strength);
  const trail = h("path", {
    d: trailPath(pool, frame),
    fill: "none",
    stroke: opts.fill,
    "stroke-width": TRAIL_WIDTH,
    "stroke-opacity": TRAIL_OPACITY,
  });
  return [trail, ...dotNodes(pool, frame, opts.fill, ctx)];
}

/** O(count) particles over the axes: seeded positions in the model domain, trails unless reduced motion, all clipped to the plot. */
export function renderParticleFlow(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "particle-flow");
  const opts = optionsOf(props);
  const pool = makePool(opts.count);
  seedPositions(pool, opts.seed, frame.x.range, frame.y.range);
  const id = asString(props["id"], "particle-flow");
  return [
    h(
      "g",
      { "data-key": id, "data-primitive": "particle-flow", "data-id": id, ...ctx.clip },
      particleNodes(pool, frame, opts, ctx),
    ),
  ];
}
