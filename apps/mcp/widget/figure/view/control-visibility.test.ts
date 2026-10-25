// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import type { SceneControl } from "@aporia/scene-runtime";
import { textFor } from "../../shared/i18n.js";
import { controlsView } from "./controls.js";
const control = (param: string, precisionOnly: boolean): SceneControl => ({
  id: param,
  kind: "slider",
  param,
  label: param,
  min: 0,
  max: 10,
  step: 1,
  init: 1,
  values: [],
  playable: false,
  precisionOnly,
});
const options = () => ({
  text: textFor({ locale: "en" }),
  reducedMotion: true,
  onInput: () => {},
  onSettle: () => {},
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});
it("keeps authored quantities available and restores a reachable focus when a precision fallback disappears", () => {
  const controls = controlsView([control("position", true), control("quantity", false)], options());
  const figure = document.createElement("figure");
  figure.append(controls.el);
  document.body.append(figure);
  controls.sync({ position: 1, quantity: 1 });
  controls.setActiveParameters?.(new Set());
  controls.setAvailable(true);
  expect(controls.el.hidden).toBe(false);
  const position = controls.el.querySelector<HTMLInputElement>('[aria-label="position"]'),
    quantity = controls.el.querySelector<HTMLInputElement>('[aria-label="quantity"]');
  expect(position?.closest<HTMLElement>(".ctl-row")?.hidden).toBe(true);
  expect(quantity?.closest<HTMLElement>(".ctl-row")?.hidden).toBe(false);
  controls.setActiveParameters?.(new Set(["position"]));
  const disclosure = controls.el.querySelector("details");
  if (disclosure) disclosure.open = true;
  position?.focus();
  controls.setActiveParameters?.(new Set());
  expect(document.activeElement).toBe(figure);
  controls.dispose();
});
it("starts the hint only when a corresponding gesture is available", () => {
  vi.useFakeTimers();
  const controls = controlsView([control("position", true)], options());
  controls.setActiveParameters?.(new Set());
  controls.setAvailable(true);
  vi.advanceTimersByTime(10_000);
  expect(controls.el.hidden).toBe(true);
  controls.setActiveParameters?.(new Set(["position"]));
  const hint = controls.el.querySelector<HTMLElement>(".interaction-hint");
  expect(controls.el.hidden).toBe(false);
  expect(hint?.style.visibility).not.toBe("hidden");
  vi.advanceTimersByTime(4500);
  expect(hint?.style.visibility).toBe("hidden");
  controls.dispose();
});
it("stops a hidden process independently of another visible quantity", () => {
  vi.useFakeTimers();
  const onInput = vi.fn(),
    process = { ...control("time", true), playable: true };
  const controls = controlsView([process, control("quantity", false)], {
    ...options(),
    reducedMotion: false,
    onInput,
  });
  controls.setActiveParameters?.(new Set(["time"]));
  controls.setAvailable(true);
  const disclosure = controls.el.querySelector("details");
  if (disclosure) disclosure.open = true;
  controls.el.querySelector<HTMLButtonElement>(".ctl-play")?.click();
  vi.advanceTimersByTime(100);
  expect(onInput).toHaveBeenCalled();
  controls.setActiveParameters?.(new Set());
  const calls = onInput.mock.calls.length;
  expect(controls.el.hidden).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(onInput).toHaveBeenCalledTimes(calls);
  controls.dispose();
});
