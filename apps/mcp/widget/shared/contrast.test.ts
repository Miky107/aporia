// WCAG AA for the text the figure draws, in both fallback themes: labels and readouts in ink, callout subs, captions
// and pending stages in muted ink, a current stage's label on its accent wash, each at least 4.5:1.
import { describe, expect, it } from "vitest";
import { FALLBACK } from "./theme.js";

const channel = (hex: string, at: number): number => {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number =>
  0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe.each(["light", "dark"] as const)("contrast in the %s theme", (theme) => {
  const t = FALLBACK[theme];
  it.each([
    ["ink on the card", t["--scene-ink"], t["--scene-surface"]],
    [
      "muted text (subs, caption, pending stages) on the card",
      t["--scene-text-muted"],
      t["--scene-surface"],
    ],
    ["a current stage's label on its accent wash", t["--scene-ink"], t["--scene-accent-soft"]],
    ["the tooltip", t["--scene-surface"], t["--scene-ink"]],
  ])("%s reaches 4.5:1", (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
