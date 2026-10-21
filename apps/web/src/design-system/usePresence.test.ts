import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usePresence } from "./usePresence";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function stubMotion(reduced: boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced, media: query }));
}

describe("usePresence", () => {
  it("keeps a closing element for its exit, then unmounts it", () => {
    vi.useFakeTimers();
    stubMotion(false);
    const { result, rerender } = renderHook(({ open }) => usePresence(open), {
      initialProps: { open: true },
    });
    rerender({ open: false });
    expect(result.current).toEqual({ mounted: true, leaving: true });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.mounted).toBe(false);
  });

  it("unmounts at once under reduced motion", () => {
    stubMotion(true);
    const { result, rerender } = renderHook(({ open }) => usePresence(open), {
      initialProps: { open: true },
    });
    rerender({ open: false });
    expect(result.current).toEqual({ mounted: false, leaving: false });
  });
});
