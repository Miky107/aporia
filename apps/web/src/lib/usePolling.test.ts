import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePolling } from "./usePolling";

describe("usePolling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks on the interval while active and stops when inactive", async () => {
    const tick = vi.fn(() => Promise.resolve());
    const { rerender } = renderHook(
      ({ active }) => {
        usePolling(tick, active, 100);
      },
      { initialProps: { active: true } },
    );
    await vi.advanceTimersByTimeAsync(250);
    expect(tick).toHaveBeenCalledTimes(2);
    rerender({ active: false });
    await vi.advanceTimersByTimeAsync(500);
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("keeps polling after a failed tick", async () => {
    const tick = vi.fn(() => Promise.reject(new Error("offline")));
    renderHook(() => {
      usePolling(tick, true, 100);
    });
    await vi.advanceTimersByTimeAsync(350);
    expect(tick).toHaveBeenCalledTimes(3);
  });
});
