import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { readoutChip } from "./describe.js";
import { readingOf } from "./text.js";

/**
 * O(expr) The live value, a number or the text a text expression picks (not listed in the contract's `derived`, but the
 * readout text and description read it), and with `chip: true` the chip text.
 */
export function deriveReadout(props: Props, ctx: RenderCtx): Derived {
  const value = { value: readingOf(props["value"], ctx) };
  return props["chip"] === true ? { ...value, chip: readoutChip(props, value, ctx) } : value;
}
