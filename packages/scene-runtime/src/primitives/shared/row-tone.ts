import { resolveToneWhen, toneWhenOf } from "../../props/dynamic.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import type { Tone } from "./tones.js";

const own = (value: unknown, tones: readonly Tone[]): Tone | undefined =>
  typeof value === "string" && (tones as readonly string[]).includes(value)
    ? (value as Tone)
    : undefined;

/**
 * O(|expr|) The tone a data row sets for itself: its `toneWhen` rule (the same `{when, then, else}` shape a primitive
 * takes) evaluated for this frame, else its own `tone`. Undefined (the primitive's tone) when neither is a valid tone.
 */
export function rowToneOf(row: Props, tones: readonly Tone[], ctx?: RenderCtx): Tone | undefined {
  const fixed = own(row["tone"], tones);
  const rule = toneWhenOf(row["toneWhen"]);
  if (rule === undefined || ctx === undefined) return fixed;
  return own(resolveToneWhen(rule, ctx.evalExpr, fixed), tones) ?? fixed;
}
