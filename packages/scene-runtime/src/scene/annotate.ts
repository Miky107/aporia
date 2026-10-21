import { renderAnnotations } from "../annotations/index.js";
import type { RenderCtx } from "../primitives/types.js";
import { asString, isRecord } from "../props/read.js";
import type { VNode } from "../vdom/index.js";
import { regionCtx, type FrameSet } from "./frames.js";

/** Annotation nodes by owner: the region id, or "" when the scene has a single unwrapped frame. */
export type AnnotationNodes = ReadonlyMap<string, VNode[]>;

export const ROOT_OWNER = "";

/**
 * Paints annotations on top of the figure, grouped per region when the scene has a layout (an annotation names its
 * region with `on`, default the first). O(annotations x regions).
 */
export function paintAnnotations(
  annotations: readonly unknown[] | undefined,
  frames: FrameSet,
  base: RenderCtx,
): AnnotationNodes {
  const [first] = frames.regions;
  if (!first) return new Map([[ROOT_OWNER, renderAnnotations(annotations, base)]]);
  const ids = new Set(frames.regions.map((r) => r.id));
  const ownerOf = (a: unknown): string => {
    const named = isRecord(a) ? asString(a["on"], "") : "";
    return ids.has(named) ? named : first.id;
  };
  return new Map(
    frames.regions.map(
      (region) =>
        [
          region.id,
          renderAnnotations(
            (annotations ?? []).filter((a) => ownerOf(a) === region.id),
            regionCtx(region, base),
          ),
        ] as const,
    ),
  );
}
