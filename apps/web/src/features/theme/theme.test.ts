import { afterEach, describe, expect, it, vi } from "vitest";

import { applyTheme, readTheme, THEME_STORAGE_KEY, useTheme } from "./theme";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe("theme", () => {
  afterEach(() => {
    useTheme.getState().setChoice("system");
  });

  it("defaults to the system scheme", () => {
    expect(readTheme(memoryStorage())).toBe("system");
    expect(readTheme(memoryStorage({ [THEME_STORAGE_KEY]: "sepia" }))).toBe("system");
  });

  it("reads a saved choice", () => {
    expect(readTheme(memoryStorage({ [THEME_STORAGE_KEY]: "light" }))).toBe("light");
  });

  it("pins the scheme on the root and releases it for system", () => {
    const root = document.createElement("html");
    applyTheme("dark", root);
    expect(root.dataset.theme).toBe("dark");
    applyTheme("system", root);
    expect(root.dataset.theme).toBeUndefined();
  });

  it("saves the choice and applies it to the document", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    useTheme.getState().setChoice("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("light");
    useTheme.getState().setChoice("system");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBeNull();
    vi.unstubAllGlobals();
  });
});
