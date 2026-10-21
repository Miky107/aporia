import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cancelJob, getJob, requestCompile } from "./api";
import { job } from "./testData";
import { compileStateFor, useCompile } from "./useCompile";

vi.mock("./api", () => ({ requestCompile: vi.fn(), getJob: vi.fn(), cancelJob: vi.fn() }));

const THREAD = "thread-1";

/** A promise the test settles by hand, so a poll can be held until the state under it has been checked. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup(): {
  result: { current: ReturnType<typeof useCompile> };
  onSucceeded: ReturnType<typeof vi.fn>;
} {
  const onSucceeded = vi.fn();
  const { result } = renderHook(() => useCompile(THREAD, { onSucceeded, intervalMs: 5 }));
  return { result, onSucceeded };
}

beforeEach(() => {
  vi.mocked(requestCompile).mockReset();
  vi.mocked(getJob).mockReset();
  vi.mocked(cancelJob).mockReset();
});

describe("compileStateFor", () => {
  it("maps final statuses to outcomes and keeps the phase for pending ones", () => {
    expect(compileStateFor(job("succeeded"), "running")).toEqual({ kind: "succeeded" });
    expect(compileStateFor(job("failed"), "running")).toEqual({ kind: "failed" });
    expect(compileStateFor(job("cancelled"), "cancelling")).toEqual({ kind: "cancelled" });
    expect(compileStateFor(job("queued"), "cancelling")).toMatchObject({ kind: "cancelling" });
  });
});

describe("useCompile", () => {
  it("runs, polls the job and calls back once it succeeds", async () => {
    const last = deferred<ReturnType<typeof job>>();
    vi.mocked(requestCompile).mockResolvedValue(job("queued"));
    vi.mocked(getJob).mockResolvedValueOnce(job("running", 0.5)).mockReturnValue(last.promise);
    const { result, onSucceeded } = setup();

    act(() => {
      result.current.start();
    });
    expect(result.current.state.kind).toBe("starting");
    await waitFor(() => {
      expect(result.current.state).toMatchObject({ kind: "running", job: { progress: 0.5 } });
    });
    last.resolve(job("succeeded"));
    await waitFor(() => {
      expect(result.current.state.kind).toBe("succeeded");
    });
    expect(onSucceeded).toHaveBeenCalledTimes(1);
  });

  it("ends in failed when the job fails", async () => {
    vi.mocked(requestCompile).mockResolvedValue(job("running"));
    vi.mocked(getJob).mockResolvedValue(job("failed"));
    const { result, onSucceeded } = setup();

    act(() => {
      result.current.start();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("failed");
    });
    expect(onSucceeded).not.toHaveBeenCalled();
  });

  it("reports a compile that cannot start", async () => {
    vi.mocked(requestCompile).mockRejectedValue(new Error("down"));
    const { result } = setup();

    act(() => {
      result.current.start();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("startError");
    });
  });
});

/** Starts a compile and waits until its job is running. */
async function startRunning(result: { current: ReturnType<typeof useCompile> }): Promise<void> {
  act(() => {
    result.current.start();
  });
  await waitFor(() => {
    expect(result.current.state.kind).toBe("running");
  });
}

describe("useCompile cancel", () => {
  it("cancels a running job", async () => {
    vi.mocked(requestCompile).mockResolvedValue(job("running"));
    vi.mocked(getJob).mockResolvedValue(job("running"));
    vi.mocked(cancelJob).mockResolvedValue(job("cancelled"));
    const { result } = setup();

    await startRunning(result);
    act(() => {
      result.current.cancel();
    });
    expect(result.current.state.kind).toBe("cancelling");
    await waitFor(() => {
      expect(result.current.state.kind).toBe("cancelled");
    });
  });

  it("treats a 409 on cancel as finished and reads how the job ended", async () => {
    vi.mocked(requestCompile).mockResolvedValue(job("running"));
    vi.mocked(getJob).mockResolvedValue(job("running"));
    vi.mocked(cancelJob).mockImplementation(() => {
      vi.mocked(getJob).mockResolvedValue(job("succeeded"));
      return Promise.resolve(null);
    });
    const { result, onSucceeded } = setup();

    await startRunning(result);
    act(() => {
      result.current.cancel();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("succeeded");
    });
    expect(onSucceeded).toHaveBeenCalled();
  });

  it("goes back to running when the cancel request fails", async () => {
    vi.mocked(requestCompile).mockResolvedValue(job("running"));
    vi.mocked(getJob).mockResolvedValue(job("running"));
    vi.mocked(cancelJob).mockRejectedValue(new Error("down"));
    const { result } = setup();

    await startRunning(result);
    act(() => {
      result.current.cancel();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("running");
    });
    expect(cancelJob).toHaveBeenCalledTimes(1);
  });
});
