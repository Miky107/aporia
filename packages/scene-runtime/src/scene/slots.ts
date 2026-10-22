import type { Box } from "../layout/types.js";
import type { Params } from "../model/index.js";
import type { Piece } from "../paint.js";
import { rightGutter } from "../primitives/callouts/items.js";
import { asString, type Props } from "../props/read.js";
import { isExternalType, type ExternalSlot } from "./externals.js";
import type { FrameSet } from "./frames.js";

type Scope = Readonly<Record<string, number>>;

/** O(params + derived) What an external engine reads: the params (derived values folded in) over the model's derived numbers. */
export const scopeOf = (params: Params, modelDerived: Scope): Scope => ({
  ...modelDerived,
  ...params,
});

/**
 * O(regions + callouts) The box an external engine fills: its layout region (else the whole canvas), less the column
 * kept on its right for the callouts that point into it. Regions are at most MAX_REGIONS.
 */
function boxOf(frames: FrameSet, index: number, canvas: Box, props: readonly Props[]): Box {
  const owner = frames.ownerOf(index);
  const box = frames.regions.find((region) => region.id === owner)?.box ?? canvas;
  const gutter = rightGutter(asString(props[index]?.["id"], ""), {
    primitives: props,
    width: box.width,
    height: box.height,
  });
  return gutter === 0 ? box : { ...box, width: box.width - gutter };
}

/** What one paint knows about its externals: the resolved props and the piece each one painted, by scene index. */
export interface SlotSource {
  readonly props: readonly Props[];
  readonly pieces: readonly (Piece | undefined)[];
  readonly frames: FrameSet;
  readonly canvas: Box;
}

/**
 * O(primitives) One slot per `space3d` / `sandbox` primitive that painted its placeholder: a withheld one is not shown
 * yet, and a replaced one fell back to a 2D primitive that another engine must not cover.
 */
export function slotsOf(
  { props, pieces, frames, canvas }: SlotSource,
  scope: Scope,
): ExternalSlot[] {
  return props.flatMap((p, index): ExternalSlot[] => {
    const type = asString(p["type"], "");
    const piece = pieces[index];
    if (!isExternalType(type) || !piece || piece.withheld || piece.replaced !== undefined)
      return [];
    return [
      {
        id: asString(p["id"], ""),
        type,
        box: boxOf(frames, index, canvas, props),
        props: p,
        scope,
      },
    ];
  });
}

/** O(slots) The same slots reading a new scope; the empty list is kept as it is. */
export const rescoped = (slots: readonly ExternalSlot[], scope: Scope): readonly ExternalSlot[] =>
  slots.length === 0 ? slots : slots.map((slot) => ({ ...slot, scope }));
