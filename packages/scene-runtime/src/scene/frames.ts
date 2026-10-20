import { clipOf } from "../context.js";
import { buildFrame, type Frame } from "../frame/index.js";
import { computeRegions, regionTransform, type Box } from "../layout/index.js";
import type { RenderCtx } from "../primitives/types.js";
import { asString, type Props } from "../props/read.js";
import type { LayoutSpec } from "../spec-extensions.js";

/** One plot area of a multi-frame scene (R-11 §5: up to two linked views), named by its layout region. */
export interface Region {
  /** The layout region id. */
  readonly id: string;
  readonly box: Box;
  readonly frame: Frame;
  readonly clipId: string;
  readonly transform: string;
}

export interface FrameSet {
  /** Empty when the scene has no layout or no region with an axes: one frame at the full canvas, no wrappers. */
  readonly regions: readonly Region[];
  /** Context a primitive paints with: the base one, or one placed in its region. O(1). */
  ctxFor(base: RenderCtx, primitive: number): RenderCtx;
  /** Region id of a primitive: the region that lists it, else the first. O(1). */
  ownerOf(primitive: number): string | undefined;
}

const FIRST_CLIP = "aporia-plot";

const NONE: FrameSet = { regions: [], ctxFor: (base) => base, ownerOf: () => undefined };

function regionOf(id: string, axes: Props, box: Box, first: boolean): Region {
  const clipId = first ? FIRST_CLIP : `${FIRST_CLIP}-${id}`;
  return { id, box, frame: buildFrame(axes, box.width, box.height), clipId, transform: regionTransform(box) };
}

const inRegion = (region: Region, base: RenderCtx): RenderCtx => ({
  ...base,
  frame: region.frame,
  width: region.box.width,
  height: region.box.height,
  clipId: region.clipId,
  clip: clipOf(region.clipId),
});

/**
 * Frames of every region that lists an axes, at the size of its box. Each region's frame is the first axes it lists.
 * O(primitives + regions) plus the layout solve (O(constraints * regions), at most 2 regions); `NONE` without a layout.
 */
export function buildFrames(layout: LayoutSpec | undefined, props: readonly Props[], width: number, height: number): FrameSet {
  if (!layout) return NONE;
  const byId = new Map(props.map((p) => [asString(p["id"], ""), p] as const));
  const boxes = computeRegions(layout, width, height);
  const laid = layout.regions ?? [];
  const owner = new Map<string, string>();
  for (const region of laid) for (const id of region.primitives) owner.set(id, region.id);
  const framed = laid.flatMap((region) => {
    const axes = region.primitives.map((id) => byId.get(id)).find((p) => p?.["type"] === "axes");
    const box = boxes.get(region.id);
    return axes && box ? [{ id: region.id, axes, box }] : [];
  });
  if (framed.length === 0) return NONE;
  const regions = framed.map((r, i) => regionOf(r.id, r.axes, r.box, i === 0));
  const firstId = regions[0]?.id ?? "";
  const ownerOfIndex = (primitive: number): string => owner.get(asString(props[primitive]?.["id"], "")) ?? firstId;
  const byRegion = new Map(regions.map((r) => [r.id, r] as const));
  return {
    regions,
    ctxFor: (base, primitive) => {
      const region = byRegion.get(ownerOfIndex(primitive));
      return region ? inRegion(region, base) : base;
    },
    ownerOf: (primitive) => ownerOfIndex(primitive),
  };
}

/** The context of a whole region (annotations). O(1). */
export const regionCtx = inRegion;
