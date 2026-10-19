import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { resolveValue } from "../shared/value.js";

/** The live value (not listed in the contract's `derived`, but the readout text and description read it). */
export const deriveReadout = (props: Props, ctx: RenderCtx): Derived => ({ value: resolveValue(props["value"], ctx) });
