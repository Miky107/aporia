import type { Box } from "../shared/boxes.js";
import type { Region } from "./layout.js";
import { ZERO_SIZE } from "./measure.js";
import type { Chain, Plan } from "./plan.js";

/** Clearance kept between two boxes on the ring. */
const RING_GAP = 8;

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w + RING_GAP &&
  b.x < a.x + a.w + RING_GAP &&
  a.y < b.y + b.h + RING_GAP &&
  b.y < a.y + a.h + RING_GAP;

/** O(V^2) Whether any two boxes come closer than the ring gap. */
function crowded(boxes: readonly Box[]): boolean {
  return boxes.some((a, i) => boxes.slice(i + 1).some((b) => overlap(a, b)));
}

/**
 * O(V^2) The real nodes on an ellipse inscribed in the region, in layer order and clockwise from the top: the layout of
 * a cycle (a loop of stages, a circulation) that is too long to lay out in layers. Undefined when the boxes would touch.
 */
export function ringBoxes(plan: Plan, region: Region): Map<string, Box> | undefined {
  const ids = plan.layers.flat().filter((id) => !id.startsWith("\u0000"));
  if (ids.length < 3) return undefined;
  const sizes = ids.map((id) => plan.sizes.get(id) ?? ZERO_SIZE);
  const rx = (region.w - Math.max(...sizes.map((s) => s.w))) / 2;
  const ry = (region.h - Math.max(...sizes.map((s) => s.h))) / 2;
  if (rx <= 0 || ry <= 0) return undefined;
  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  const boxes = ids.map((id, i): Box => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / ids.length;
    const s = sizes[i] ?? ZERO_SIZE;
    return {
      x: cx + rx * Math.cos(a) - s.w / 2,
      y: cy + ry * Math.sin(a) - s.h / 2,
      w: s.w,
      h: s.h,
    };
  });
  if (crowded(boxes)) return undefined;
  return new Map(ids.map((id, i) => [id, boxes[i] ?? { x: cx, y: cy, w: 0, h: 0 }] as const));
}

/** O(E) Chains for a ring: every edge runs straight between its endpoints, with no dummy in between. */
export const ringChains = (plan: Plan): Chain[] =>
  plan.chains.map((c) => ({ from: c.from, to: c.to, ids: [c.from, c.to], reversed: false }));
