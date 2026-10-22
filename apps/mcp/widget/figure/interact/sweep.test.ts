// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { bindSweep } from "./sweep.js";
import type { SceneControl } from "@aporia/scene-runtime";

test("sweeps the plotted range with snapping, but never while the question is locked", () => {
  const host = document.createElement("div");
  host.innerHTML = '<svg><g data-primitive="axes"><line /></g></svg>';
  const line = host.querySelector("line");
  if (!line) throw new Error("missing line");
  line.getBoundingClientRect = () => ({ left: 20, width: 200 }) as DOMRect;
  host.setPointerCapture = vi.fn();
  const control: SceneControl = {
    id: "c",
    kind: "slider",
    param: "x",
    label: "Position",
    min: 0,
    max: 10,
    step: 1,
    values: [],
    init: 0,
    playable: false,
  };
  let allowed = false;
  const input = vi.fn(),
    settle = vi.fn();
  const dispose = bindSweep(host, [control], { allowed: () => allowed, input, settle });
  const pointer = (type: string, x: number) =>
    Object.assign(new Event(type), { pointerId: 1, clientX: x });
  host.dispatchEvent(pointer("pointerdown", 120));
  expect(input).not.toHaveBeenCalled();
  allowed = true;
  host.dispatchEvent(pointer("pointerdown", 120));
  expect(input).toHaveBeenLastCalledWith("x", 5);
  host.dispatchEvent(pointer("pointermove", 220));
  host.dispatchEvent(pointer("pointerup", 220));
  expect(settle).toHaveBeenLastCalledWith("x", 10);
  dispose();
});
