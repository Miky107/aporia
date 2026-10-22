import { expect, test, vi } from "vitest";
import { createLoop } from "./loop.js";

test("request schedules one frame however many times it is asked", () => {
  const schedule = vi.fn(() => () => undefined);
  const loop = createLoop(schedule, () => false);
  loop.request();
  loop.request();
  expect(schedule).toHaveBeenCalledTimes(1);
});

test("a frame that reports motion schedules the next one, and an idle frame stops the loop", () => {
  let callback: (() => void) | undefined;
  const schedule = vi.fn((next: () => void) => {
    callback = next;
    return () => undefined;
  });
  let frames = 0;
  const loop = createLoop(schedule, () => {
    frames += 1;
    return frames < 3;
  });
  loop.request();
  callback?.();
  callback?.();
  callback?.();
  expect(frames).toBe(3);
  expect(schedule).toHaveBeenCalledTimes(3);
});

test("stop cancels the pending frame and ignores later requests", () => {
  const cancel = vi.fn();
  const schedule = vi.fn(() => cancel);
  const loop = createLoop(schedule, () => false);
  loop.request();
  loop.stop();
  expect(cancel).toHaveBeenCalledTimes(1);
  loop.request();
  expect(schedule).toHaveBeenCalledTimes(1);
});
