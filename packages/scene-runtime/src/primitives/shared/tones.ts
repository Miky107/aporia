import { TONES } from "../../catalog/index.js";
import { oneOf } from "../../props/read.js";

export type Tone = "ink" | "accent" | "tension" | "muted";
const INK = "#141a21";

/** Hex of a tone prop restricted to the tones the primitive allows. */
export function toneColor(value: unknown, allowed: readonly Tone[], fallback: Tone): string {
  return TONES[oneOf(value, allowed, fallback)] ?? INK;
}

export const color = (name: Tone): string => TONES[name] ?? INK;
/** Secondary text from the mockup (`--mut`); contrast 5.9:1 on white, above the 4.5:1 of ADR-029 §9. */
export const TEXT_MUTED = "#5b6670";
export const GRID_LINE = "#dde3e8";
