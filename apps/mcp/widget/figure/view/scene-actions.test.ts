// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { resetAction } from "./scene-actions.js";
it("moves focus to the figure when its camera action ceases to apply", () => {
  const figure = document.createElement("figure"),
    reset = resetAction(),
    action = vi.fn();
  figure.append(reset.el);
  document.body.append(figure);
  reset.set(action, "Vue d’ensemble");
  reset.el.focus();
  expect(document.activeElement).toBe(reset.el);
  reset.set(undefined, "Vue d’ensemble");
  expect(reset.el.hidden).toBe(true);
  expect(document.activeElement).toBe(figure);
  reset.el.click();
  expect(action).not.toHaveBeenCalled();
  figure.remove();
});
