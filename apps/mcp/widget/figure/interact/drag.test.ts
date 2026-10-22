// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { bindDrags, keyAxis, markDrags, type DragHost } from "./drag.js";
import type { Draggable } from "./targets.js";

const plane: Draggable = {
  target: "p",
  param: "x",
  min: 0,
  max: 4,
  step: 0.5,
  label: "x",
  y: { param: "y", min: 0, max: 2, step: 0.5 },
};

/** A stage whose mark sits at (10·x, −10·y) on screen, the way a point on axes moves with its params. */
function stage() {
  const host = document.createElement("div");
  host.innerHTML = '<svg><g data-id="p"><circle r="4"/></g></svg>';
  host.setPointerCapture = vi.fn();
  const params: Record<string, number> = { x: 1, y: 1 };
  const circle = host.querySelector("circle");
  if (!circle) throw new Error("no mark");
  circle.getBoundingClientRect = () =>
    ({
      left: 10 * (params["x"] ?? 0),
      top: -10 * (params["y"] ?? 0),
      width: 0,
      height: 0,
    }) as DOMRect;
  const settle = vi.fn();
  const h: DragHost = {
    host,
    value: (p) => params[p] ?? 0,
    input: (p, v) => {
      params[p] = v;
    },
    settle,
    tip: vi.fn(),
    say: (d, v) => `${d.label} = ${String(v)}`,
  };
  return { host, circle, params, settle, h };
}

const pointer = (type: string, x: number, y: number): Event =>
  new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });

describe("a 2D drag", () => {
  it("follows the pointer on both params and settles both on release", () => {
    const { host, circle, params, settle, h } = stage();
    markDrags(host, [plane], h);
    const unbind = bindDrags([plane], h);
    circle.dispatchEvent(pointer("pointerdown", 10, -10));
    host.dispatchEvent(pointer("pointermove", 31, -14));
    expect(params).toEqual({ x: 3, y: 1.5 });
    host.dispatchEvent(pointer("pointerup", 31, -14));
    expect(settle.mock.calls).toEqual([
      ["x", 3],
      ["y", 1.5],
    ]);
    unbind();
  });

  it("moves the second param with up and down, the first with left and right", () => {
    expect(keyAxis(plane, "ArrowUp").param).toBe("y");
    expect(keyAxis(plane, "ArrowLeft").param).toBe("x");
    const { host, params, h } = stage();
    markDrags(host, [plane], h);
    const unbind = bindDrags([plane], h);
    const mark = host.querySelector('[data-id="p"]');
    expect(mark?.getAttribute("aria-valuetext")).toBe("x = 1 · y = 1");
    mark?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(params).toEqual({ x: 1, y: 1.5 });
    unbind();
  });
});
