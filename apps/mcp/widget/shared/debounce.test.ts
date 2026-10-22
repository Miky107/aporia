import { describe, expect, it, vi } from "vitest";
import { debounce } from "./debounce.js";

describe("debounce", () => {
  it("calls once with the latest arguments after the quiet period", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = debounce(fn, 700);
    d(1);
    d(2);
    vi.advanceTimersByTime(699);
    expect(fn).not.toHaveBeenCalled();
    d(3);
    vi.advanceTimersByTime(700);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(3);
    vi.useRealTimers();
  });

  it("flushes the pending call and cancels without calling", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = debounce(fn, 700);
    d("a");
    d.flush();
    expect(fn).toHaveBeenCalledWith("a");
    d("b");
    d.cancel();
    vi.advanceTimersByTime(2000);
    expect(fn).toHaveBeenCalledTimes(1);
    d.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
