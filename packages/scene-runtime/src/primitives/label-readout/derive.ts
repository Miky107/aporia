import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { resolveValue } from "../shared/value.js";
import { readoutChip } from "./describe.js";

/**
 * O(expr) The live value (not listed in the contract's `derived`, but the readout text and description read it), and
 * with `chip: true` the chip text a host lists under the figure.
 */
export function deriveReadout(props: Props, ctx: RenderCtx): Derived {
  const value = { value: resolveValue(props["value"], ctx) };
  return props["chip"] === true ? { ...value, chip: readoutChip(props, value, ctx) } : value;
}
