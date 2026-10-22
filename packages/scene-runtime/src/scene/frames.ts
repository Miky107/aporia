import { clipOf } from "../context.js";
import { frameOf, isFrameType, type Frame } from "../frame/index.js";
import type { Natural } from "../layout/content.js";
import { computeRegions, regionTransform, type Box } from "../layout/index.js";
import { itemsOf } from "../primitives/callouts/items.js";
import { plotGutter } from "../primitives/callouts/plot.js";
import type { RenderCtx } from "../primitives/types.js";
import { asString, type Props } from "../props/read.js";
import type { LayoutSpec } from "../spec-extensions.js";

/** One area of a multi-view scene (R-11 §5: linked views), named by its layout region. */
export interface Region {
  /** The layout region id. */
  readonly id: string;
  readonly box: Box;
  /** The frame of the first axes or number-line the region lists; a region of tables, structures or an assembly has none. */
  readonly frame: Frame | undefined;
  readonly clipId: string;
  readonly transform: string;
}

export interface FrameSet {
  /** Empty when the scene has no layout region: one frame at the full canvas, no wrappers. */
  readonly regions: readonly Region[];
  /** Context a primitive paints with: the base one, or one placed in its region. O(1). */
  ctxFor(base: RenderCtx, primitive: number): RenderCtx;
  /** Region id of a primitive: the region that lists it, else the first. O(1). */
  ownerOf(primitive: number): string | undefined;
}

const FIRST_CLIP = "aporia-plot";

const NONE: FrameSet = { regions: [], ctxFor: (base) => base, ownerOf: () => undefined };

/** A layout region's box and the frame primitive it lists first, if any. */
interface Area {
  readonly id: string;
  readonly framing: Props | undefined;
  readonly box: Box;
}

/** O(primitives + callouts) A region and its frame, narrowed by the column the frame's callouts need on its right. */
function regionOf({ id, framing, box }: Area, first: boolean, props: readonly Props[]): Region {
  const clipId = first ? FIRST_CLIP : `${FIRST_CLIP}-${id}`;
  const frame = frameOf(
    framing,
    box.width - plotGutter(framing, props, box.width, box.height),
    box.height,
  );
  return { id, box, frame, clipId, transform: regionTransform(box) };
}

const inRegion = (region: Region, base: RenderCtx): RenderCtx => ({
  ...base,
  frame: region.frame,
  width: region.box.width,
  height: region.box.height,
  clipId: region.clipId,
  clip: region.frame ? clipOf(region.clipId) : {},
});

/**
 * O(items) The region of what a callouts primitive no region lists points at (its first target), so its columns sit in
 * that region and never spill into a neighbour; undefined for any other primitive.
 */
function targetRegion(
  p: Props | undefined,
  owner: ReadonlyMap<string, string>,
): string | undefined {
  if (p?.["type"] !== "callouts") return undefined;
  return itemsOf(p)
    .map((it) => owner.get(it.owner))
    .find((id) => id !== undefined);
}

/**
 * One area per layout region at the size of its box (stacked regions of text and tables as tall as `natural` says
 * their content is); a region's frame is the first frame primitive it lists. O(primitives +
 * regions) plus the layout solve (at most MAX_REGIONS regions); `NONE` without a layout.
 */
export function buildFrames(
  layout: LayoutSpec | undefined,
  props: readonly Props[],
  size: { readonly width: number; readonly height: number; readonly natural?: Natural },
): FrameSet {
  if (!layout) return NONE;
  const byId = new Map(props.map((p) => [asString(p["id"], ""), p] as const));
  const boxes = computeRegions(layout, size.width, size.height, size.natural);
  const laid = layout.regions ?? [];
  const owner = new Map<string, string>();
  for (const region of laid) for (const id of region.primitives) owner.set(id, region.id);
  const areas = laid.flatMap((region): Area[] => {
    const framing = region.primitives
      .map((id) => byId.get(id))
      .find((p) => isFrameType(p?.["type"]));
    const box = boxes.get(region.id);
    return box ? [{ id: region.id, framing, box }] : [];
  });
  if (areas.length === 0) return NONE;
  const regions = areas.map((area, i) => regionOf(area, i === 0, props));
  const firstId = regions[0]?.id ?? "";
  const byRegion = new Map(regions.map((r) => [r.id, r] as const));
  const ownerOfIndex = (primitive: number): string => {
    const p = props[primitive];
    const named = owner.get(asString(p?.["id"], "")) ?? targetRegion(p, owner);
    return named !== undefined && byRegion.has(named) ? named : firstId;
  };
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
