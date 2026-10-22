import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { firstFocused, placeCode } from "./place.js";

/** O(text) Number of lines and the first focused one (1-based in the text, 0 when none). */
export function deriveCode(props: Props, ctx: RenderCtx): Derived {
  const { source } = placeCode(props, ctx);
  return { lines: source.lines.length, focused: firstFocused(source) };
}
