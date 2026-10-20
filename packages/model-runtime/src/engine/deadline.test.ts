import { describe, expect, it } from "vitest";
import { createVirtualClock, drive } from "../testing/index.js";
import { createDeadline, pullWithin, scaleTimeout, timeoutScaleOf } from "./deadline.js";

async function* slow(clock: ReturnType<typeof createVirtualClock>, ms: number): AsyncGenerator<number> {
  await clock.sleep(ms);
  yield 1;
}

describe("createDeadline", () => {
  it("tracks the remaining time against the clock", async () => {
    const clock = createVirtualClock(100);
    const d = createDeadline(clock, 500);
    expect(d.at).toBe(600);
    expect(d.remaining()).toBe(500);
    await clock.advance(200);
    expect(d.remaining()).toBe(300);
    await clock.advance(600);
    expect(d.remaining()).toBe(-300);
  });
});

describe("pullWithin", () => {
  it("returns the item when it arrives first and leaves no timer behind", async () => {
    const clock = createVirtualClock();
    const it1 = slow(clock, 50);
    const pulled = await drive(clock, pullWithin(it1, 1000, clock, new AbortController().signal));
    expect(pulled).toEqual({ kind: "item", result: { done: false, value: 1 } });
    expect(clock.pending).toBe(0);
  });

  it("times out when the item is late", async () => {
    const clock = createVirtualClock();
    const pulled = await drive(clock, pullWithin(slow(clock, 5000), 100, clock, new AbortController().signal));
    expect(pulled).toEqual({ kind: "timeout" });
    expect(clock.now()).toBe(100);
  });

  it("reports aborted when the signal fires first", async () => {
    const clock = createVirtualClock();
    const controller = new AbortController();
    void clock.sleep(10).then(() => { controller.abort(); });
    const pulled = await drive(clock, pullWithin(slow(clock, 5000), 1000, clock, controller.signal));
    expect(pulled).toEqual({ kind: "aborted" });
  });

  it("clamps a negative timeout to zero (immediate timeout)", async () => {
    const clock = createVirtualClock();
    const pulled = await drive(clock, pullWithin(slow(clock, 5000), -5, clock, new AbortController().signal));
    expect(pulled).toEqual({ kind: "timeout" });
  });

  it("reports completion of the iterator as an item with done: true", async () => {
    const clock = createVirtualClock();
    const empty: AsyncGenerator<number> = (async function* () {
      await Promise.resolve();
      yield* [] as number[];
    })();
    const pulled = await drive(clock, pullWithin(empty, 100, clock, new AbortController().signal));
    expect(pulled).toMatchObject({ kind: "item", result: { done: true } });
  });
});

describe("scaleTimeout", () => {
  it("multiplies by the scale and rounds to whole milliseconds", () => {
    expect(scaleTimeout(2500, 5)).toBe(12_500);
    expect(scaleTimeout(6000, 1)).toBe(6000);
    expect(scaleTimeout(1001, 1.5)).toBe(1502);
    expect(scaleTimeout(3, 0.5)).toBe(2);
  });
});

describe("timeoutScaleOf", () => {
  it("reads the catalog scale and falls back to 1 when the catalog carries none", () => {
    expect(timeoutScaleOf({ timeoutScale: 5 })).toBe(5);
    expect(timeoutScaleOf({})).toBe(1);
  });
});
