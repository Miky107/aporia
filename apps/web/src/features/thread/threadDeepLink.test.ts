import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOW, THREAD_ID } from "../../test/fixtures";
import type { Thread } from "../session/contracts";
import { conversationStore } from "../session/conversation/conversationStore";
import { EMPTY_THREAD } from "./threadData";
import { useThreadDeepLink } from "./threadDeepLink";
import { DOCUMENT_VERSION, writeDocument } from "./threadPersistence";

const open = vi.hoisted(() => vi.fn());

vi.mock("./useThreadList", () => ({ useOpenThread: () => open }));

const OTHER_ID = "7d9a2f5e-1c3b-4e8a-9f0d-2b6c4a8e1f37";

function serverThread(id: string, title: string): Thread {
  return { id, title, mode: "learn", state: "active", createdAt: NOW, updatedAt: NOW };
}

function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

function setCurrent(threadId: string | null): void {
  conversationStore
    .getState()
    .restore({ threadId, sessionId: null, streamUrl: null, clientSeq: 0 });
}

beforeEach(() => {
  open.mockClear();
  vi.stubGlobal("localStorage", memoryStorage());
  setCurrent(THREAD_ID);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("useThreadDeepLink", () => {
  it("opens the thread ?thread= names and clears the param", async () => {
    window.history.replaceState(null, "", `/?thread=${OTHER_ID}#top`);
    const load = vi.fn(() => Promise.resolve(serverThread(OTHER_ID, "derivadas")));
    renderHook(() => {
      useThreadDeepLink(load);
    });
    await waitFor(() => {
      expect(open).toHaveBeenCalledWith({ threadId: OTHER_ID, title: "derivadas" });
    });
    expect(load).toHaveBeenCalledWith(OTHER_ID);
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      "/#top",
    );
  });

  it("opens a thread this device saved without asking the server", async () => {
    writeDocument(window.localStorage, {
      version: DOCUMENT_VERSION,
      threadId: OTHER_ID,
      sessionId: null,
      streamUrl: null,
      clientSeq: 0,
      data: { ...EMPTY_THREAD, title: "guardado" },
    });
    window.history.replaceState(null, "", `/?thread=${OTHER_ID}`);
    const load = vi.fn(() => Promise.reject(new Error("unused")));
    renderHook(() => {
      useThreadDeepLink(load);
    });
    await waitFor(() => {
      expect(open).toHaveBeenCalledWith({ threadId: OTHER_ID, title: "guardado" });
    });
    expect(load).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });
});

describe("useThreadDeepLink with nothing to open", () => {
  it("keeps the default thread when the id is unknown", async () => {
    window.history.replaceState(null, "", "/?thread=not-mine");
    const load = vi.fn(() => Promise.reject(new Error("404")));
    renderHook(() => {
      useThreadDeepLink(load);
    });
    await waitFor(() => {
      expect(window.location.search).toBe("");
    });
    expect(open).not.toHaveBeenCalled();
    expect(conversationStore.getState().threadId).toBe(THREAD_ID);
  });

  it("does nothing more when the link names the current thread", async () => {
    window.history.replaceState(null, "", `/?thread=${THREAD_ID}`);
    const load = vi.fn(() => Promise.resolve(serverThread(THREAD_ID, "integrales")));
    renderHook(() => {
      useThreadDeepLink(load);
    });
    await waitFor(() => {
      expect(window.location.search).toBe("");
    });
    expect(open).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it("leaves the URL alone without the param", () => {
    window.history.replaceState(null, "", "/?other=1");
    const load = vi.fn(() => Promise.reject(new Error("unused")));
    renderHook(() => {
      useThreadDeepLink(load);
    });
    expect(window.location.search).toBe("?other=1");
    expect(load).not.toHaveBeenCalled();
  });
});
