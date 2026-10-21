import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useReviewDue } from "./useReviewDue";

const api = vi.hoisted(() => ({ getReviewSummary: vi.fn() }));

vi.mock("./api/review", () => api);

describe("useReviewDue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts due challenges together with due recall prompts", async () => {
    api.getReviewSummary.mockResolvedValue({ dueCount: 2, challengeDueCount: 3, nextDueAt: null });
    const { result } = renderHook(() => useReviewDue());
    await waitFor(() => {
      expect(result.current).toBe(5);
    });
  });

  it("counts a challenge alone as something due", async () => {
    api.getReviewSummary.mockResolvedValue({ dueCount: 0, challengeDueCount: 1, nextDueAt: null });
    const { result } = renderHook(() => useReviewDue());
    await waitFor(() => {
      expect(result.current).toBe(1);
    });
  });

  it("stays silent when the summary cannot be read", async () => {
    api.getReviewSummary.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useReviewDue());
    await waitFor(() => {
      expect(api.getReviewSummary).toHaveBeenCalled();
    });
    expect(result.current).toBeNull();
  });
});
