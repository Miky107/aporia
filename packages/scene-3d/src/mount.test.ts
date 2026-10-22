// @vitest-environment jsdom
import type { Space3dProps } from "@aporia/core/generated";
import { expect, test, vi } from "vitest";
import type { RenderPort } from "./render/ports.js";
import { MESSAGES } from "./a11y/messages.js";
import type { Space3dOptions } from "./api.js";
import { mountWith, type MountDeps } from "./mount.js";
import { Space3dLimitError } from "./scene/limits.js";
import { boxes } from "./test-fixtures.js";

const SMALL: Space3dProps = {
  caption: "Knee",
  pick: true,
  objects: [
    { id: "femur", shape: "box", label: "Femur", material: "bone", size: ["$w", 1, 1] },
    { id: "ball", shape: "sphere", radius: 0.5 },
  ],
};

const OPTS: Space3dOptions = { scope: { w: 2 }, reducedMotion: false, text: { locale: "en" } };

/** Browser parts replaced by fakes: a render port that records calls, a queue of frames, and a size observer. */
function fakes() {
  const queue: Array<() => void> = [];
  const renderer = { setSize: vi.fn(), draw: vi.fn<RenderPort["draw"]>(), dispose: vi.fn() };
  const pick = vi.fn((): string | undefined => undefined);
  const stopSizing = vi.fn();
  let resize: ((width: number, height: number) => void) | undefined;
  const deps: MountDeps = {
    createRenderer: () => renderer,
    picker: { pick },
    schedule: (callback) => {
      queue.push(callback);
      return () => undefined;
    },
    observe: (_host, onSize) => {
      resize = onSize;
      return stopSizing;
    },
  };
  const flush = (): void => {
    for (let next = queue.shift(); next; next = queue.shift()) next();
  };
  const sizeChange = (width: number, height: number): void => {
    resize?.(width, height);
  };
  return { deps, renderer, pick, stopSizing, flush, sizeChange };
}

function pointer(type: string, x: number, y: number): Event {
  return Object.assign(new Event(type, { bubbles: true }), {
    pointerId: 1,
    clientX: x,
    clientY: y,
  });
}

function key(el: HTMLElement, name: string, shift = false): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: name,
    shiftKey: shift,
    cancelable: true,
    bubbles: true,
  });
  el.dispatchEvent(event);
  return event;
}

function canvasOf(host: HTMLElement): HTMLCanvasElement {
  const canvas = host.querySelector("canvas");
  if (!canvas) throw new Error("no canvas");
  Object.assign(canvas, { setPointerCapture: () => undefined });
  return canvas;
}

const liveText = (host: HTMLElement): string =>
  host.querySelector("[role='status']")?.textContent ?? "";

test("the host becomes an application region named by the caption, with the canvas and a live region", () => {
  const host = document.createElement("div");
  const { deps, renderer } = fakes();
  mountWith(host, SMALL, OPTS, deps);
  expect(host.getAttribute("role")).toBe("application");
  expect(host.getAttribute("aria-label")).toBe("Knee");
  expect(host.getAttribute("aria-description")).toBe(MESSAGES["keyboard.help"]);
  expect(host.querySelector("canvas")).not.toBeNull();
  expect(host.querySelector("[aria-live='polite']")).not.toBeNull();
  expect(renderer.setSize).toHaveBeenCalledWith(640, 400);
});

test("without a caption the host is named by the translated space name", () => {
  const host = document.createElement("div");
  mountWith(host, { objects: [] }, OPTS, fakes().deps);
  expect(host.getAttribute("aria-label")).toBe(MESSAGES["space.name"]);
});

test("arrow keys move focus through the objects and announce each one", () => {
  const host = document.createElement("div");
  mountWith(host, SMALL, OPTS, fakes().deps);
  const first = key(host, "ArrowRight");
  expect(first.defaultPrevented).toBe(true);
  expect(liveText(host)).toBe("Focused Femur.");
  key(host, "ArrowRight");
  expect(liveText(host)).toBe("Focused ball.");
  key(host, "ArrowRight");
  expect(liveText(host)).toBe("Focused Femur.");
});

test("Enter selects the focused object and Escape clears the selection", () => {
  const host = document.createElement("div");
  const onSelect = vi.fn();
  mountWith(host, SMALL, { ...OPTS, onSelect, navigation: true }, fakes().deps);
  key(host, "ArrowRight");
  key(host, "Enter");
  expect(onSelect).toHaveBeenLastCalledWith("femur");
  key(host, "Escape");
  expect(onSelect).toHaveBeenLastCalledWith(null);
  expect(liveText(host)).toBe(MESSAGES["clear.announce"]);
});

test("Tab steps into the scene and is released past the last object", () => {
  const host = document.createElement("div");
  mountWith(host, SMALL, OPTS, fakes().deps);
  expect(key(host, "Tab").defaultPrevented).toBe(true);
  expect(liveText(host)).toBe("Focused Femur.");
  key(host, "Tab");
  expect(liveText(host)).toBe("Focused ball.");
  expect(key(host, "Tab").defaultPrevented).toBe(false);
});

test("Shift+Tab from the first object is released back to the page", () => {
  const host = document.createElement("div");
  mountWith(host, SMALL, OPTS, fakes().deps);
  key(host, "Tab");
  expect(key(host, "Tab", true).defaultPrevented).toBe(false);
});

test("a shift-arrow orbits the camera and is consumed", () => {
  const host = document.createElement("div");
  const { deps, renderer, flush } = fakes();
  mountWith(host, SMALL, OPTS, deps);
  flush();
  renderer.draw.mockClear();
  expect(key(host, "ArrowLeft", true).defaultPrevented).toBe(true);
  flush();
  expect(renderer.draw).toHaveBeenCalled();
});

test("a tap selects the object under the pointer, and empty space clears the selection", () => {
  const host = document.createElement("div");
  const onSelect = vi.fn();
  const { deps, pick } = fakes();
  mountWith(host, SMALL, { ...OPTS, onSelect, navigation: true }, deps);
  const canvas = canvasOf(host);
  pick.mockReturnValue("ball");
  canvas.dispatchEvent(pointer("pointerdown", 5, 5));
  canvas.dispatchEvent(pointer("pointerup", 5, 5));
  expect(onSelect).toHaveBeenLastCalledWith("ball");
  pick.mockReturnValue(undefined);
  canvas.dispatchEvent(pointer("pointerdown", 5, 5));
  canvas.dispatchEvent(pointer("pointerup", 5, 5));
  expect(onSelect).toHaveBeenLastCalledWith(null);
});

test("focus highlights objects and asks for a frame; resize ignores empty sizes", () => {
  const host = document.createElement("div");
  const { deps, renderer, flush, sizeChange } = fakes();
  const handle = mountWith(host, SMALL, OPTS, deps);
  renderer.draw.mockClear();
  handle.focus(["ball"]);
  flush();
  expect(renderer.draw).toHaveBeenCalled();
  renderer.setSize.mockClear();
  handle.resize(0, 0);
  expect(renderer.setSize).not.toHaveBeenCalled();
  handle.resize(300, 200);
  expect(renderer.setSize).toHaveBeenLastCalledWith(300, 200);
  sizeChange(320, 240);
  expect(renderer.setSize).toHaveBeenLastCalledWith(320, 240);
});

test("update re-resolves the scene under the new scope", () => {
  const host = document.createElement("div");
  const { deps, flush } = fakes();
  const handle = mountWith(host, SMALL, OPTS, deps);
  handle.update({ w: 3 });
  flush();
  expect(handle.describe()).toContain("Femur");
});

test("describe names the visible objects in the mount locale", () => {
  const host = document.createElement("div");
  const handle = mountWith(host, SMALL, OPTS, fakes().deps);
  const text = handle.describe();
  expect(text).toContain("Femur");
  expect(text).toContain("ball");
});

test("dispose removes what the mount added, and repeating it does nothing", () => {
  const host = document.createElement("div");
  const { deps, renderer, stopSizing } = fakes();
  const handle = mountWith(host, SMALL, OPTS, deps);
  handle.dispose();
  handle.dispose();
  expect(host.children).toHaveLength(0);
  expect(host.getAttribute("role")).toBeNull();
  expect(renderer.dispose).toHaveBeenCalledTimes(1);
  expect(stopSizing).toHaveBeenCalledTimes(1);
  const drawn = renderer.draw.mock.calls.length;
  expect(key(host, "ArrowRight").defaultPrevented).toBe(false);
  handle.update({ w: 4 });
  handle.focus(["ball"]);
  handle.resize(10, 10);
  expect(renderer.draw.mock.calls.length).toBe(drawn);
});

test("a scene over the limits is refused before the host is touched", () => {
  const host = document.createElement("div");
  expect(() => mountWith(host, boxes(401), OPTS, fakes().deps)).toThrow(Space3dLimitError);
  expect(host.children).toHaveLength(0);
  expect(host.getAttribute("role")).toBeNull();
});

test("fixed cameras still allow pointer selection and leave wheel scrolling available", () => {
  const host = document.createElement("div");
  const { deps, pick } = fakes();
  pick.mockReturnValue("femur");
  const onSelect = vi.fn();
  const handle = mountWith(
    host,
    { ...SMALL, camera: { orbit: false } },
    { ...OPTS, onSelect, navigation: true },
    deps,
  );
  const canvas = canvasOf(host);
  canvas.dispatchEvent(new MouseEvent("click", { clientX: 5, clientY: 5 }));
  expect(onSelect).toHaveBeenCalledWith("femur");
  const wheel = new WheelEvent("wheel", { deltaY: 10, cancelable: true });
  canvas.dispatchEvent(wheel);
  expect(wheel.defaultPrevented).toBe(false);
  expect(host.textContent).toContain("Tap a part");
  handle.dispose();
});

test("the view exposes manipulation instructions and a reset that restores its camera", () => {
  const host = document.createElement("div");
  const { deps, renderer, flush } = fakes();
  const handle = mountWith(host, SMALL, { ...OPTS, navigation: true }, deps);
  flush();
  const camera = renderer.draw.mock.calls[0]?.[1];
  if (!camera) throw new Error("missing camera");
  const initial = camera.position.clone();
  key(host, "ArrowRight", true);
  flush();
  expect(camera.position.distanceTo(initial)).toBeGreaterThan(0);
  expect(host.textContent).toContain("Drag to rotate");
  host.querySelector<HTMLButtonElement>("button")?.click();
  flush();
  expect(camera.position.distanceTo(initial)).toBeLessThan(1e-8);
  handle.dispose();
  expect(host.querySelector("[data-space-navigation]")).toBeNull();
});

test("dragging a declared piece changes its parameter instead of orbiting the view", () => {
  const host = document.createElement("div");
  const { deps, pick } = fakes();
  pick.mockReturnValue("femur");
  const onParamInput = vi.fn();
  const onParamSettle = vi.fn();
  const handle = mountWith(
    host,
    SMALL,
    {
      ...OPTS,
      drags: [{ target: "femur", param: "w", min: 1, max: 5, step: 0.1 }],
      onParamInput,
      onParamSettle,
    },
    deps,
  );
  const canvas = canvasOf(host);
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;
  canvas.dispatchEvent(pointer("pointerdown", 20, 20));
  canvas.dispatchEvent(pointer("pointermove", 120, 20));
  canvas.dispatchEvent(pointer("pointerup", 120, 20));
  expect(onParamInput).toHaveBeenLastCalledWith("w", 4);
  expect(onParamSettle).toHaveBeenLastCalledWith("w", 4);
  handle.dispose();
});
