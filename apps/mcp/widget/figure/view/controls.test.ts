// @vitest-environment jsdom
import type { SceneControl } from "@aporia/scene-runtime";
import { describe, expect, it, vi } from "vitest";
import { textFor } from "../../shared/i18n.js";
import { controlsView, type ControlsOptions } from "./controls.js";

const TEXT = textFor({ locale: "en-US" });

const control = (over: Partial<SceneControl>): SceneControl => ({
  id: "c",
  kind: "slider",
  param: "angle",
  label: "Angle",
  min: 0,
  max: 60,
  step: 1,
  values: [],
  init: 10,
  playable: false,
  ...over,
});

const options = (over: Partial<ControlsOptions> = {}): ControlsOptions => ({
  text: TEXT,
  reducedMotion: false,
  onInput: () => undefined,
  onSettle: () => undefined,
  ...over,
});

describe("controls", () => {
  it("hides and disables the controls until they are available", () => {
    const view = controlsView([control({})], options());
    expect(view.el.hidden).toBe(true);
    view.setAvailable(true);
    expect(view.el.hidden).toBe(false);
    expect(view.el.querySelector("fieldset")?.disabled).toBe(false);
    view.setAvailable(false);
    expect(view.el.hidden).toBe(true);
    expect(view.el.querySelector("fieldset")?.disabled).toBe(true);
  });

  it("steps through discrete values and settles each step", () => {
    const onSettle = vi.fn();
    const c = control({ kind: "stepper", values: [1, 2, 4], init: 2 });
    const view = controlsView([c], options({ onSettle }));
    const [minus, plus] = Array.from(
      view.el.querySelectorAll<HTMLButtonElement>(".ctl-stepper button"),
    );
    plus?.click();
    plus?.click();
    expect(onSettle).toHaveBeenLastCalledWith(c, 4);
    minus?.click();
    expect(onSettle).toHaveBeenLastCalledWith(c, 2);
  });

  it("shows values set elsewhere and flips switches", () => {
    const onInput = vi.fn();
    const view = controlsView(
      [control({}), control({ id: "t", kind: "toggle", param: "on", init: 0 })],
      options({ onInput }),
    );
    view.sync({ angle: 30 });
    expect(view.el.querySelector<HTMLInputElement>("input")?.value).toBe("30");
    const sw = view.el.querySelector<HTMLButtonElement>("[role=switch]");
    sw?.click();
    expect(sw?.getAttribute("aria-checked")).toBe("true");
    expect(onInput).toHaveBeenCalledWith("on", 1);
  });

  it("offers play only for playable controls without reduced motion, and hides when empty", () => {
    expect(
      controlsView([control({ playable: true })], options()).el.querySelector(".ctl-play"),
    ).not.toBeNull();
    expect(
      controlsView(
        [control({ playable: true })],
        options({ reducedMotion: true }),
      ).el.querySelector(".ctl-play"),
    ).toBeNull();
    expect(controlsView([], options()).el.hidden).toBe(true);
  });
});

describe("compact controls", () => {
  it("reads a stepper as ‹ 3 / 5 › and disables the ends", async () => {
    const { stopText } = await import("./controls.js");
    const c = control({ kind: "stepper", values: [0, 1, 2, 3, 4, 5], init: 0 });
    const view = controlsView([c], options());
    expect(view.el.querySelector(".seg-value")?.textContent).toBe("0 / 5");
    const [minus] = Array.from(view.el.querySelectorAll<HTMLButtonElement>(".seg-btn"));
    expect(minus?.disabled).toBe(true);
    view.sync({ [c.param]: 3 });
    expect(view.el.querySelector(".seg-value")?.textContent).toBe("3 / 5");
    expect(stopText(c, 3, textFor({ locale: "en" }))).toBe("3 / 5");
  });

  it("names the play icon for screen readers", () => {
    const play = controlsView([control({ playable: true })], options()).el.querySelector(
      ".ctl-play",
    );
    expect(play?.getAttribute("aria-label")).toMatch(/^Play /);
    expect(play?.getAttribute("aria-pressed")).toBe("false");
  });
});
