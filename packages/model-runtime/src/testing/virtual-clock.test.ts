import { describe, expect, it } from "vitest";
import { createVirtualClock, drive } from "./virtual-clock.js";

describe("virtual clock", () => {
  it("starts at the given time and does not move on its own", async () => {
    const clock = createVirtualClock(1000);
    expect(clock.now()).toBe(1000);
    await Promise.resolve();
    expect(clock.now()).toBe(1000);
  });

  it("advance fires due timers in order and lands exactly on the target", async () => {
    const clock = createVirtualClock();
    const order: string[] = [];
    void clock.sleep(30).then(() => order.push("b"));
    void clock.sleep(10).then(() => order.push("a"));
    void clock.sleep(100).then(() => order.push("c"));
    await clock.advance(50);
    expect(order).toEqual(["a", "b"]);
    expect(clock.now()).toBe(50);
    expect(clock.pending).toBe(1);
  });

  it("timers observe their own fire time while advancing", async () => {
    const clock = createVirtualClock();
    const seen: number[] = [];
    void clock.sleep(10).then(() => seen.push(clock.now()));
    void clock.sleep(40).then(() => seen.push(clock.now()));
    await clock.advance(100);
    expect(seen).toEqual([10, 40]);
  });

  it("sleep resolves 'elapsed', or 'aborted' on abort and for pre-aborted signals", async () => {
    const clock = createVirtualClock();
    const c = new AbortController();
    const aborted = clock.sleep(1000, c.signal);
    const elapsed = clock.sleep(5);
    c.abort();
    await clock.advance(5);
    expect(await aborted).toBe("aborted");
    expect(await elapsed).toBe("elapsed");
    expect(clock.pending).toBe(0);
    expect(await clock.sleep(1, c.signal)).toBe("aborted");
  });

  it("abort after a timer fired is a no-op", async () => {
    const clock = createVirtualClock();
    const c = new AbortController();
    const p = clock.sleep(5, c.signal);
    await clock.advance(5);
    c.abort();
    expect(await p).toBe("elapsed");
  });

  it("advanceToNext jumps to the earliest timer; false when none", async () => {
    const clock = createVirtualClock();
    expect(await clock.advanceToNext()).toBe(false);
    void clock.sleep(70);
    void clock.sleep(20);
    expect(await clock.advanceToNext()).toBe(true);
    expect(clock.now()).toBe(20);
    expect(await clock.advanceToNext()).toBe(true);
    expect(clock.now()).toBe(70);
  });
});

describe("drive", () => {
  it("drives sleeps to completion in virtual time", async () => {
    const clock = createVirtualClock();
    const work = (async () => {
      await clock.sleep(1000);
      await clock.sleep(2000);
      return clock.now();
    })();
    expect(await drive(clock, work)).toBe(3000);
  });

  it("returns immediately settled work and propagates rejection", async () => {
    const clock = createVirtualClock();
    expect(await drive(clock, Promise.resolve(7))).toBe(7);
    await expect(drive(clock, Promise.reject(new Error("bad")))).rejects.toThrow("bad");
  });

  it("throws on a true deadlock instead of hanging", async () => {
    const clock = createVirtualClock();
    await expect(drive(clock, new Promise<never>(() => undefined))).rejects.toThrow(/no pending timers/);
  });
});
