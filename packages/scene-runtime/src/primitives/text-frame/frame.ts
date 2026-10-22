import { asString, type Props } from "../../props/read.js";
import { tagGutter } from "../annotated-text/tags.js";
import type { RenderCtx } from "../types.js";
import { layoutText, type TextLayout } from "./layout.js";
import { textOf } from "./source.js";

/** A text-frame as drawn: its text, the wrapped layout, and the gutter its role tags keep on the right. */
export interface FrameText {
  readonly text: string;
  readonly layout: TextLayout;
  readonly gutter: number;
}

/** O(n) memoized per frame and width, so the frame, its annotations and highlights share one layout. */
export function frameText(frame: Props, ctx: RenderCtx): FrameText {
  const id = asString(frame["id"], "");
  const text = textOf(frame, ctx);
  const gutter = tagGutter(id, ctx.primitives, ctx.width);
  const layout = ctx.memo(`text-layout:${id}:${String(ctx.width)}`, () =>
    layoutText(text, ctx.width - gutter),
  );
  return { text, layout, gutter };
}
