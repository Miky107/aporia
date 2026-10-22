// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { attachGestures, TAP_PX, type GestureSink } from "./gestures.js";

function sinkSpies(): GestureSink {
  return {
    onPress: vi.fn(),
    onDrag: vi.fn(),
    onPinch: vi.fn(),
    onWheel: vi.fn(),
    onTap: vi.fn(),
    onRelease: vi.fn(),
  };
}

/** A surface with gestures attached; jsdom has no pointer capture, so it is stubbed. */
function surface() {
  const el = document.createElement("div");
  Object.assign(el, { setPointerCapture: vi.fn() });
  const sink = sinkSpies();
  const detach = attachGestures(el, sink);
  return { el, sink, detach };
}

function pointer(type: string, id: number, x: number, y: number): Event {
  return Object.assign(new Event(type, { bubbles: true }), {
    pointerId: id,
    clientX: x,
    clientY: y,
  });
}

test("a drag reports the press, each move and the release, but no tap", () => {
  const { el, sink } = surface();
  el.dispatchEvent(pointer("pointerdown", 1, 10, 10));
  el.dispatchEvent(pointer("pointermove", 1, 15, 12));
  el.dispatchEvent(pointer("pointerup", 1, 15, 12));
  expect(sink.onPress).toHaveBeenCalledTimes(1);
  expect(sink.onDrag).toHaveBeenCalledWith(5, 2);
  expect(sink.onTap).not.toHaveBeenCalled();
  expect(sink.onRelease).toHaveBeenCalledTimes(1);
});

test("a press and release within the tap distance is a tap at the release point", () => {
  const { el, sink } = surface();
  expect(TAP_PX).toBe(4);
  el.dispatchEvent(pointer("pointerdown", 1, 10, 10));
  el.dispatchEvent(pointer("pointermove", 1, 11, 10));
  el.dispatchEvent(pointer("pointerup", 1, 11, 10));
  expect(sink.onTap).toHaveBeenCalledWith(11, 10);
});

test("a cancelled pointer is never a tap", () => {
  const { el, sink } = surface();
  el.dispatchEvent(pointer("pointerdown", 1, 10, 10));
  el.dispatchEvent(pointer("pointercancel", 1, 10, 10));
  expect(sink.onTap).not.toHaveBeenCalled();
  expect(sink.onRelease).toHaveBeenCalledTimes(1);
});

test("two pointers report the change in their separation as a pinch", () => {
  const { el, sink } = surface();
  el.dispatchEvent(pointer("pointerdown", 1, 0, 0));
  el.dispatchEvent(pointer("pointerdown", 2, 10, 0));
  el.dispatchEvent(pointer("pointermove", 2, 20, 0));
  expect(sink.onPinch).toHaveBeenCalledWith(0.5);
  expect(sink.onDrag).not.toHaveBeenCalled();
});

test("the release is reported only once the last pointer lifts", () => {
  const { el, sink } = surface();
  el.dispatchEvent(pointer("pointerdown", 1, 0, 0));
  el.dispatchEvent(pointer("pointerdown", 2, 10, 0));
  el.dispatchEvent(pointer("pointerup", 1, 0, 0));
  expect(sink.onRelease).not.toHaveBeenCalled();
  el.dispatchEvent(pointer("pointerup", 2, 10, 0));
  expect(sink.onRelease).toHaveBeenCalledTimes(1);
});

test("moves and lifts from pointers that never pressed are ignored", () => {
  const { el, sink } = surface();
  el.dispatchEvent(pointer("pointermove", 9, 5, 5));
  el.dispatchEvent(pointer("pointerup", 9, 5, 5));
  expect(sink.onDrag).not.toHaveBeenCalled();
  expect(sink.onRelease).not.toHaveBeenCalled();
});

test("the wheel zooms by its delta and the page does not scroll", () => {
  const { el, sink } = surface();
  const wheel = new WheelEvent("wheel", { deltaY: 40, cancelable: true });
  el.dispatchEvent(wheel);
  expect(sink.onWheel).toHaveBeenCalledWith(40);
  expect(wheel.defaultPrevented).toBe(true);
});

test("detaching removes every listener", () => {
  const { el, sink, detach } = surface();
  detach();
  el.dispatchEvent(pointer("pointerdown", 1, 0, 0));
  el.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
  expect(sink.onPress).not.toHaveBeenCalled();
  expect(sink.onWheel).not.toHaveBeenCalled();
});

test("a stationary two-finger gesture never selects an object when released", () => {
  const { el, sink } = surface();
  el.dispatchEvent(pointer("pointerdown", 1, 0, 0));
  el.dispatchEvent(pointer("pointerdown", 2, 10, 0));
  el.dispatchEvent(pointer("pointerup", 1, 0, 0));
  el.dispatchEvent(pointer("pointerup", 2, 10, 0));
  expect(sink.onTap).not.toHaveBeenCalled();
});
