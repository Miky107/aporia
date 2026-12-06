import { TONES } from "../../catalog/index.js";
import { oneOf } from "../../props/read.js";

export type Tone = "ink" | "accent" | "tension" | "muted";
const INK = "#141a21";

/**
 * O(1) A themeable paint: the host page defines `--scene-<name>` (mapped to its design tokens, light or dark)
 * and the catalog hex is the fallback when it does not, so a scene rendered outside the app stays legible.
 */
export const themed = (name: string, hex: string): string => `var(--scene-${name}, ${hex})`;

/** Paint of a tone prop restricted to the tones the primitive allows. */
export function toneColor(value: unknown, allowed: readonly Tone[], fallback: Tone): string {
  return color(oneOf(value, allowed, fallback));
}

export const color = (name: Tone): string => themed(name, TONES[name] ?? INK);
/** Secondary text from the mockup (`--mut`); contrast 5.9:1 on white, above the 4.5:1 minimum for text (WCAG AA). */
export const TEXT_MUTED = themed("text-muted", "#5b6670");
export const GRID_LINE = themed("line", "#dde3e8");
/** Card and node fill: the figure surface, so boxes read as cut-outs in either theme. */
export const SURFACE = themed("surface", "#ffffff");
/** Soft accent wash for a selected or current element. */
export const ACCENT_SOFT = themed("accent-soft", TONES["accentSoft"] ?? "#d8f0ec");
/** Primary text paint. */
export const TEXT_INK = color("ink");
