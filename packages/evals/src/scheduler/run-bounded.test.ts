import { describe, expect, it } from "vitest";
import { runBounded, type SchedulerOptions } from "./run-bounded";

type Outcome = { readonly value: number } | { readonly error: string };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function options(overrides: Partial<SchedulerOptions<number, Outcome>> = {}): SchedulerOptions<number, Outcome> {
  return { concurrency: 3, timeoutMs: 1000, onError: (_item, error) => ({ error: error.message }), ...overrides };
}

describe("runBounded", () => {
  it("returns an empty array for no items", async () => {
    expect(await runBounded([], options(), () => Promise.resolve({ value: 0 }))).toEqual([]);
  });

  it("never exceeds the concurrency limit and does use it", async () => {
    let running = 0;
    let peak = 0;
    const items = Array.from({ length: 12 }, (_, i) => i);
    await runBounded(items, options({ concurrency: 3 }), async (item) => {
      running += 1;
      peak = Math.max(peak, running);
      await sleep(5);
      running -= 1;
      return { value: item };
    });
    expect(peak).toBe(3);
  });

  it("treats concurrency below 1 as 1", async () => {
    let running = 0;
    let peak = 0;
    await runBounded([1, 2, 3], options({ concurrency: 0 }), async (item) => {
      running += 1;
      peak = Math.max(peak, running);
      await sleep(2);
      running -= 1;
      return { value: item };
    });
    expect(peak).toBe(1);
  });

});

describe("runBounded ordering and timeouts", () => {
  it("returns results in input order whatever the completion order", async () => {
    const items = [30, 1, 20, 2, 10];
    const results = await runBounded(items, options({ concurrency: 5 }), async (item) => {
      await sleep(item);
      return { value: item };
    });
    expect(results).toEqual(items.map((value) => ({ value })));
  });

  it("reports onResult with the item's input index in completion order", async () => {
    const seen: number[] = [];
    await runBounded([40, 1], options({ concurrency: 2, onResult: (_result, index) => void seen.push(index) }), async (item) => {
      await sleep(item);
      return { value: item };
    });
    expect(seen).toEqual([1, 0]);
  });

  it("turns a timeout into an error result without hanging, and aborts the worker signal", async () => {
    let aborted = false;
    const results = await runBounded([1, 2], options({ timeoutMs: 20 }), async (item, signal) => {
      if (item === 1) {
        signal.addEventListener("abort", () => {
          aborted = true;
        });
        await new Promise<never>(() => undefined);
      }
      return { value: item };
    });
    expect(results[0]).toEqual({ error: "case timed out or was aborted (limit 20 ms)" });
    expect(results[1]).toEqual({ value: 2 });
    expect(aborted).toBe(true);
  });

  it("converts worker rejections, including non-Error throws, via onError", async () => {
    const results = await runBounded([1, 2, 3], options(), (item) => {
      if (item === 1) {
        return Promise.reject(new Error("boom"));
      }
      if (item === 2) {
        return Promise.reject(new Error("string-ish"));
      }
      return Promise.resolve({ value: item });
    });
    expect(results).toEqual([{ error: "boom" }, { error: "string-ish" }, { value: 3 }]);
  });

});

describe("runBounded abort", () => {
  it("stops starting new items once the outer signal aborts", async () => {
    const controller = new AbortController();
    const started: number[] = [];
    const results = await runBounded([1, 2, 3, 4], options({ concurrency: 1, signal: controller.signal }), async (item) => {
      started.push(item);
      if (item === 2) {
        controller.abort();
      }
      await sleep(1);
      return { value: item };
    });
    expect(started).toEqual([1, 2]);
    expect(results).toHaveLength(4);
    expect(results[2]).toBeUndefined();
  });

  it("runs nothing when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    await runBounded([1, 2], options({ signal: controller.signal }), () => {
      calls += 1;
      return Promise.resolve({ value: 0 });
    });
    expect(calls).toBe(0);
  });
});
