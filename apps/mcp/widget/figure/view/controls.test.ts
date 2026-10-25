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
    view.el.querySelector<HTMLButtonElement>('[data-value="4"]')?.click();
    expect(onSettle).toHaveBeenLastCalledWith(c, 4);
    view.el.querySelector<HTMLButtonElement>('[data-value="2"]')?.click();
    expect(onSettle).toHaveBeenLastCalledWith(c, 2);
  });

  it("shows values set elsewhere and flips switches", () => {
    const onInput = vi.fn();
    const view = controlsView(
      [control({}), control({ id: "t", kind: "toggle", param: "on", init: 0 })],
      options({ onInput }),
    );
    view.sync({ angle: 30 });
    view.setAvailable(true);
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
    expect(view.el.querySelector('[data-value="0"]')?.getAttribute("aria-pressed")).toBe("true");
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

describe("play and manual manipulation", () => {
  it("settles the visible value when paused and stops playback on manual input", () => {
    vi.useFakeTimers();
    const onSettle = vi.fn();
    const onInput = vi.fn();
    const c = control({ playable: true });
    const view = controlsView([c], options({ onSettle, onInput }));
    const play = view.el.querySelector<HTMLButtonElement>(".ctl-play");
    play?.click();
    vi.advanceTimersByTime(180);
    play?.click();
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle.mock.calls[0]?.[1]).toBe(onInput.mock.calls.at(-1)?.[1]);
    play?.click();
    vi.advanceTimersByTime(90);
    const slider = view.el.querySelector<HTMLInputElement>("input");
    if (!slider) throw new Error("missing slider");
    slider.value = "25";
    slider.dispatchEvent(new Event("input"));
    const count = onInput.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(onInput).toHaveBeenCalledTimes(count);
    expect(play?.getAttribute("aria-pressed")).toBe("false");
    view.dispose();
    vi.useRealTimers();
  });
});

it("keeps representation choices named and synchronizes teacher and person changes", () => {
  const onInput = vi.fn(),
    onSettle = vi.fn();
  const c = control({
    kind: "select",
    values: [0, 1, 2],
    labels: ["Word", "Token", "Vector"],
    init: 0,
  });
  const view = controlsView([c], options({ onInput, onSettle }));
  const select = view.el.querySelector("select");
  if (!select) throw new Error("missing select");
  expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Word", "Token", "Vector"]);
  view.sync({ angle: 2 });
  expect(select.value).toBe("2");
  select.value = "1";
  select.dispatchEvent(new Event("change"));
  expect(onInput).toHaveBeenLastCalledWith("angle", 1);
  expect(onSettle).toHaveBeenLastCalledWith(c, 1);
  expect(view.el.querySelector(".ctl-play")).toBeNull();
});

it("only exposes a manipulation when its representation can use it", () => {
  const c = control({ visibleAt: { param: "view", values: [2, 3] } });
  const view = controlsView([c], options());
  view.sync({ view: 0 });
  expect(view.el.querySelector<HTMLElement>(".ctl-row")?.hidden).toBe(true);
  view.sync({ view: 3, angle: 20 });
  expect(view.el.querySelector<HTMLElement>(".ctl-row")?.hidden).toBe(false);
  expect(view.el.querySelector<HTMLInputElement>("input")?.value).toBe("20");
});

it("keeps native exact inputs under a disclosure without duplicating visible sliders", () => {
  const view = controlsView([control({ precisionOnly: true })], options());
  const details = view.el.querySelector("details");
  expect(details?.open).toBe(false);
  expect(details?.querySelector('input[type="number"]')).not.toBeNull();
  expect(view.el.querySelector('input[type="range"]')).toBeNull();
  view.dispose();
});
it("keeps a native fallback collapsed beside an independently authored quantity control", () => {
  const view = controlsView(
    [control({}), control({ id: "p", param: "p", precisionOnly: true })],
    options(),
  );
  expect(view.el.querySelectorAll('input[type="range"]').length).toBe(1);
  expect(view.el.querySelector('details input[type="number"]')).not.toBeNull();
  view.dispose();
});

it("allows partial exact-input drafts and commits a legal model value", () => {
  const onInput = vi.fn(),
    onSettle = vi.fn(),
    view = controlsView(
      [control({ min: 0, max: 1, step: 0.1, init: 0.2, precisionOnly: true })],
      options({ onInput, onSettle }),
    );
  document.body.append(view.el);
  view.setAvailable(true);
  const input = view.el.querySelector<HTMLInputElement>("input");
  expect(input).not.toBeNull();
  if (!input) return;
  input.focus();
  input.value = "";
  input.dispatchEvent(new Event("input"));
  view.sync({ angle: 0.2 });
  expect(input.value).toBe("");
  expect(onInput).not.toHaveBeenCalled();
  input.value = "0.35";
  input.dispatchEvent(new Event("input"));
  expect(input.value).toBe("0.35");
  input.dispatchEvent(new Event("change"));
  expect(input.value).toBe("0.3");
  expect(onSettle).toHaveBeenCalledWith(expect.objectContaining({ param: "angle" }), 0.3);
  view.dispose();
  view.el.remove();
});

it("commits an exact draft on blur or Enter without duplicate settled events", () => {
  const onSettle = vi.fn(),
    view = controlsView(
      [control({ min: 0, max: 1, step: 0.1, init: 0.2, precisionOnly: true })],
      options({ onSettle }),
    );
  const input = view.el.querySelector<HTMLInputElement>("input");
  expect(input).not.toBeNull();
  if (!input) return;
  input.value = "0.26";
  input.dispatchEvent(new Event("input"));
  input.dispatchEvent(new FocusEvent("blur"));
  expect(input.value).toBe("0.3");
  expect(onSettle).toHaveBeenCalledTimes(1);
  input.dispatchEvent(new FocusEvent("blur"));
  expect(onSettle).toHaveBeenCalledTimes(1);
  input.value = "0.14";
  input.dispatchEvent(new Event("input"));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  expect(input.value).toBe("0.1");
  expect(onSettle).toHaveBeenCalledTimes(2);
  input.dispatchEvent(new Event("change"));
  input.dispatchEvent(new FocusEvent("blur"));
  expect(onSettle).toHaveBeenCalledTimes(2);
  view.dispose();
});
