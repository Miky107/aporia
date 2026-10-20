import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEvidenceEmitter } from "./evidenceEmitter";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createEvidenceEmitter", () => {
  it("sends only the last value of a drag", () => {
    const send = vi.fn();
    const { emit } = createEvidenceEmitter(send, 100);
    [1, 2, 3].forEach((value) => {
      emit({ momentId: "m", param: "n", value });
      vi.advanceTimersByTime(50);
    });
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledExactlyOnceWith({ momentId: "m", param: "n", value: 3 });
  });

  it("keeps moments and params independent and flushes on demand", () => {
    const send = vi.fn();
    const { emit, flush } = createEvidenceEmitter(send, 100);
    emit({ momentId: "a", param: "n", value: 1 });
    emit({ momentId: "b", param: "n", value: 2 });
    flush();
    expect(send).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(500);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
