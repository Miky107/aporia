// WCAG AA for the text the figure draws, in both fallback themes: labels and readouts in ink, callout subs, captions
// and pending stages in muted ink, a current stage's label on its accent wash, each at least 4.5:1.
import { describe, expect, it } from "vitest";
import { BASE_CSS } from "./styles.js";
import { FALLBACK } from "./theme.js";
import { FIGURE_CSS } from "../figure/view/styles.js";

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
    ["accent text on the card", t["--scene-accent-text"], t["--scene-surface"]],
    ["accent text on the secondary surface", t["--scene-accent-text"], t["--scene-surface-2"]],
    ["accent text on its wash", t["--scene-accent-text"], t["--scene-accent-soft"]],
    ["the primary button's label on its accent", t["--scene-surface"], t["--scene-accent-text"]],
    [
      "muted text on the secondary surface (notices)",
      t["--scene-text-muted"],
      t["--scene-surface-2"],
    ],
  ])("%s reaches 4.5:1", (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

// Non-text parts (the focus ring, the unselected stage dot) need 3:1 against the card.
describe.each(["light", "dark"] as const)("non-text contrast in the %s theme", (theme) => {
  const t = FALLBACK[theme];
  it("the focus ring reaches 3:1 on the card", () => {
    expect(contrast(t["--scene-accent"], t["--scene-surface"])).toBeGreaterThanOrEqual(3);
  });
  it("the stage dot's colour (text-muted) reaches 3:1 on the card", () => {
    expect(contrast(t["--scene-text-muted"], t["--scene-surface"])).toBeGreaterThanOrEqual(3);
  });
});

describe("the styles use the tokens the contrast above covers", () => {
  it("writes accent text, not the drawn accent, for text and the primary button", () => {
    expect(BASE_CSS).toMatch(/\.btn\.primary \{[^}]*background: var\(--scene-accent-text\)/);
    expect(FIGURE_CSS).toMatch(
      /\.btn\.icon-btn\[aria-pressed="true"\] \{ color: var\(--scene-accent-text\)/,
    );
    expect(FIGURE_CSS).toMatch(
      /\.stage-dot\[aria-pressed="true"\] \{ color:var\(--scene-accent-text\)/,
    );
    expect(FIGURE_CSS).toMatch(/text\.is-selected \{ fill: var\(--scene-accent-text\)/);
  });
  it("draws the unselected stage dot in muted text ink, not the tertiary colour", () => {
    expect(FIGURE_CSS).toMatch(/\.stage-dot \{[^}]*color:var\(--scene-text-muted\)/);
  });
});
