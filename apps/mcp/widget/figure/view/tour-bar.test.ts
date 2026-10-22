// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { textFor } from "../../shared/i18n.js";
import type { TourStep } from "../tour/tour.js";
import { tourBar, type TourBarOptions } from "./tour-bar.js";

const STEPS: readonly TourStep[] = [
  { id: "flat", title: "Flat", caption: "The arm lies flat.", set: { angle: 0 }, focus: [] },
  { id: "half", title: "Halfway", caption: "The load rises.", set: { angle: 30 }, focus: [] },
];

const options = (over: Partial<TourBarOptions> = {}): TourBarOptions => ({
  text: textFor({ locale: "en-US" }),
  reducedMotion: false,
  full: false,
  onAction: () => undefined,
  ...over,
});

const cards = (root: HTMLElement): HTMLButtonElement[] =>
  Array.from(root.querySelectorAll<HTMLButtonElement>(".tour-card"));
const caption = (root: HTMLElement): HTMLElement | null => root.querySelector(".tour-caption");

describe("tour bar", () => {
  it("shows no current step and no caption until the person uses the tour", () => {
    const bar = tourBar(options());
    bar.render(STEPS, undefined, false);
    expect(bar.el.hidden).toBe(false);
    expect(cards(bar.el).map((b) => b.getAttribute("aria-current"))).toEqual(["false", "false"]);
    expect(caption(bar.el)?.hidden).toBe(true);
    expect(bar.el.querySelector(".sr")?.textContent).toBe("");
  });

  it("marks the current step and shows its caption", () => {
    const bar = tourBar(options());
    bar.render(STEPS, { index: 1, playing: true }, false);
    expect(cards(bar.el).map((b) => b.getAttribute("aria-current"))).toEqual(["false", "step"]);
    expect(caption(bar.el)?.hidden).toBe(false);
    expect(caption(bar.el)?.textContent).toBe("The load rises.");
    expect(bar.el.querySelector(".tour-play")?.textContent).toBe("Pause");
  });

  it("disables every control while locked and hides when there are no steps", () => {
    const bar = tourBar(options());
    bar.render(STEPS, { index: 0, playing: false }, true);
    expect(Array.from(bar.el.querySelectorAll("button")).every((b) => b.disabled)).toBe(true);
    expect(caption(bar.el)?.hidden).toBe(true);
    bar.render([], undefined, false);
    expect(bar.el.hidden).toBe(true);
  });

  it("reports the card picked and hides play under reduced motion", () => {
    const onAction = vi.fn();
    const bar = tourBar(options({ onAction, reducedMotion: true }));
    bar.render(STEPS, undefined, false);
    cards(bar.el)[1]?.click();
    expect(onAction).toHaveBeenCalledWith({ go: 1 });
    expect(bar.el.querySelector<HTMLButtonElement>(".tour-play")?.hidden).toBe(true);
  });

  it("lists every caption in the full variant and keeps the live caption empty", () => {
    const bar = tourBar(options({ full: true }));
    bar.render(STEPS, { index: 0, playing: false }, false);
    expect(
      Array.from(bar.el.querySelectorAll(".tour-step-caption")).map((p) => p.textContent),
    ).toEqual(["The arm lies flat.", "The load rises."]);
    expect(caption(bar.el)?.hidden).toBe(true);
  });
});
