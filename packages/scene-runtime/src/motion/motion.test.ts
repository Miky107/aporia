import { expect, it } from "vitest";
import { createMotion, interpolate, samplePath, type MotionClock } from "./index.js";
function clock() {
  let time = 0,
    id = 0;
  const pending = new Map<number, () => void>();
  const api: MotionClock = {
    now: () => time,
    request: (cb) => {
      pending.set(++id, cb);
      return id;
    },
    cancel: (id) => {
      pending.delete(id as number);
    },
  };
  return {
    api,
    pending,
    advance(ms: number) {
      time += ms;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((cb) => {
        cb();
      });
    },
  };
}
it("seeks, reverses from the current pose and releases all frames", () => {
  const c = clock(),
    motion = createMotion(c.api);
  let value = 0;
  const t = motion.timeline({
    duration: 1000,
    easing: "linear",
    apply: (p) => {
      value = p;
    },
  });
  t.play();
  c.advance(400);
  expect(value).toBeCloseTo(0.4);
  t.play({ to: 0 });
  c.advance(200);
  expect(value).toBeCloseTo(0.2);
  t.cancel();
  c.advance(200);
  expect(value).toBeCloseTo(0.2);
  t.seek(0.8);
  expect(value).toBe(0.8);
  t.play();
  motion.dispose();
  expect(c.pending.size).toBe(0);
  t.seek(0);
  expect(value).toBe(0.8);
});
it("pauses elapsed time while hidden and restores endpoints without replay", () => {
  const c = clock(),
    motion = createMotion(c.api);
  let value = 0;
  const t = motion.timeline({
    duration: 1000,
    easing: "linear",
    apply: (p) => {
      value = p;
    },
  });
  t.play();
  c.advance(250);
  motion.pause();
  c.advance(10000);
  expect(value).toBe(0.25);
  motion.resume();
  c.advance(250);
  expect(value).toBe(0.5);
  t.seek(1);
  expect(value).toBe(1);
  expect(c.pending.size).toBe(0);
});
it("applies the same final state immediately for reduced motion", () => {
  const c = clock();
  let value = 0;
  createMotion(c.api, true)
    .timeline({
      duration: 5000,
      apply: (p) => {
        value = p;
      },
    })
    .play();
  expect(value).toBe(1);
  expect(c.pending.size).toBe(0);
});
it("interpolates explicit point correspondences and rejects different topology", () => {
  expect(
    interpolate(
      [
        [0, 2],
        [2, 4],
      ],
      [
        [2, 4],
        [4, 6],
      ],
      0.5,
    ),
  ).toEqual([
    [1, 3],
    [3, 5],
  ]);
  expect(() => interpolate([0], [0, 1], 0.5)).toThrow("topology");
  expect(
    samplePath(
      [
        [0, 0],
        [1, 0],
        [1, 3],
      ],
      3,
    ),
  ).toEqual([
    [0, 0],
    [1, 1],
    [1, 3],
  ]);
});

it("replays completed timelines safely and disables idle handles with their owner", () => {
  const c = clock(),
    motion = createMotion(c.api);
  let value = 0;
  const t = motion.timeline({
    duration: 100,
    apply: (progress) => {
      value = progress;
    },
  });
  t.play();
  c.advance(100);
  expect(c.pending.size).toBe(0);
  motion.pause();
  t.play({ from: 1, to: 0 });
  c.advance(1000);
  expect(value).toBe(1);
  motion.resume();
  c.advance(100);
  expect(value).toBe(0);
  motion.dispose();
  t.play();
  t.seek(1);
  expect(value).toBe(0);
  expect(c.pending.size).toBe(0);
});

it("resamples a long path uniformly with a bounded number of output points", () => {
  const path = Array.from({ length: 10000 }, (_, i) => [i, 0]);
  const samples = samplePath(path, 4096);
  expect(samples[0]).toEqual([0, 0]);
  expect(samples.at(-1)).toEqual([9999, 0]);
  expect(samples[2048]?.[0]).toBeCloseTo((9999 * 2048) / 4095);
});
