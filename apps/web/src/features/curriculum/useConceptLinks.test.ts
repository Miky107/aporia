import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { decideLink, listLinks } from "./api";
import { link } from "./testData";
import { restoreLink, useConceptLinks } from "./useConceptLinks";

vi.mock("./api", () => ({ listLinks: vi.fn(), decideLink: vi.fn() }));

const ITEMS = [link("l-1"), link("l-2"), link("l-3")];

beforeEach(() => {
  vi.mocked(listLinks).mockReset().mockResolvedValue({ items: ITEMS, nextCursor: null });
  vi.mocked(decideLink).mockReset();
});

async function ready(): Promise<{ current: ReturnType<typeof useConceptLinks> }> {
  const { result } = renderHook(() => useConceptLinks());
  await waitFor(() => {
    expect(result.current.state.kind).toBe("ready");
  });
  return result;
}

function ids(result: { current: ReturnType<typeof useConceptLinks> }): string[] {
  const { state } = result.current;
  return state.kind === "ready" ? state.items.map((item) => item.id) : [];
}

describe("useConceptLinks", () => {
  it("asks for suggested links", async () => {
    await ready();
    expect(listLinks).toHaveBeenCalledWith("suggested");
  });

  it("asks only for the links suggested in the given thread", async () => {
    const { result } = renderHook(() => useConceptLinks("thread-1"));
    await waitFor(() => {
      expect(result.current.state.kind).toBe("ready");
    });
    expect(listLinks).toHaveBeenCalledWith({ status: "suggested", threadId: "thread-1" });
  });

  it("removes a confirmed link at once", async () => {
    vi.mocked(decideLink).mockResolvedValue(link("l-2", { status: "confirmed" }));
    const result = await ready();

    act(() => {
      result.current.decide(ITEMS[1] as never, "confirm");
    });
    expect(ids(result)).toEqual(["l-1", "l-3"]);
    expect(result.current.notice).toBe("confirmed");
    expect(decideLink).toHaveBeenCalledWith("l-2", "confirm");
  });

  it("puts the link back in place when saving fails", async () => {
    vi.mocked(decideLink).mockRejectedValue(new Error("down"));
    const result = await ready();

    act(() => {
      result.current.decide(ITEMS[1] as never, "reject");
    });
    expect(ids(result)).toEqual(["l-1", "l-3"]);
    await waitFor(() => {
      expect(result.current.notice).toBe("failed");
    });
    expect(ids(result)).toEqual(["l-1", "l-2", "l-3"]);
  });

  it("shows an error when the list cannot load and reloads on demand", async () => {
    vi.mocked(listLinks).mockRejectedValueOnce(new Error("down"));
    const { result } = renderHook(() => useConceptLinks());
    await waitFor(() => {
      expect(result.current.state.kind).toBe("error");
    });
    act(() => {
      result.current.reload();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("ready");
    });
  });
});

describe("restoreLink", () => {
  it("never duplicates a link that is already listed", () => {
    expect(restoreLink(ITEMS, link("l-1"), 2).map((item) => item.id)).toEqual([
      "l-1",
      "l-2",
      "l-3",
    ]);
  });
});
