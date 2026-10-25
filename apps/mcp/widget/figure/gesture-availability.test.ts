// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { paintedParameters, watchGestureAvailability } from "./gesture-availability.js";

it("ignores definitions and inactive native panels while retaining visible gesture bindings", () => {
  const layer = document.createElement("div");
  layer.innerHTML =
    '<svg><defs><g data-stage-params="template"/></defs><g data-stage-params="x y"/><g aria-hidden="true"><g data-stage-params="hidden"/></g></svg><div hidden><button data-stage-params="piece"></button></div>';
  expect([...paintedParameters(layer)]).toEqual(["x", "y"]);
  layer.querySelector("div")?.removeAttribute("hidden");
  expect(paintedParameters(layer).has("piece")).toBe(true);
});
it("refreshes availability for visibility changes without observing geometry frames or surviving disposal", async () => {
  const layer = document.createElement("div");
  layer.innerHTML = '<svg><g data-stage-params="x"/></svg>';
  const active = vi.fn(),
    stop = watchGestureAvailability(
      {
        el: document.createElement("div"),
        sync: () => {},
        setAvailable: () => {},
        dispose: () => {},
        setActiveParameters: active,
      },
      layer,
    );
  const mark = layer.querySelector("g");
  expect(active).toHaveBeenCalledOnce();
  mark?.setAttribute("transform", "translate(10 0)");
  await Promise.resolve();
  expect(active).toHaveBeenCalledOnce();
  mark?.setAttribute("aria-hidden", "true");
  await vi.waitFor(() => {
    expect(active).toHaveBeenCalledTimes(2);
  });
  expect(active.mock.calls.at(-1)?.[0]).toEqual(new Set());
  stop();
  mark?.removeAttribute("aria-hidden");
  await Promise.resolve();
  expect(active).toHaveBeenCalledTimes(2);
});
