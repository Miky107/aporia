import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearQueryParam, safeNext, tokenFromUrl } from "./routes";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("safeNext", () => {
  it("keeps a same-site absolute path, with its query", () => {
    expect(safeNext("/sessions")).toBe("/sessions");
    expect(safeNext("/chat?thread=t-1")).toBe("/chat?thread=t-1");
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["empty", ""],
    ["relative", "sessions"],
    ["absolute URL", "https://evil.test/"],
    ["protocol-relative", "//evil.test/"],
    ["backslash protocol-relative", "/\\evil.test/"],
  ])("falls back to the home path for %s", (_label, raw) => {
    expect(safeNext(raw)).toBe("/");
  });
});

describe("tokenFromUrl", () => {
  it("reads the token from the query string", () => {
    window.history.replaceState(null, "", "/verify?token=abc123");
    expect(tokenFromUrl()).toBe("abc123");
  });

  it("returns null when the parameter is absent or empty", () => {
    window.history.replaceState(null, "", "/verify");
    expect(tokenFromUrl()).toBeNull();

    window.history.replaceState(null, "", "/verify?token=");
    expect(tokenFromUrl()).toBeNull();
  });
});

describe("clearQueryParam", () => {
  it("removes only the named parameter from the address bar", () => {
    window.history.replaceState(null, "", "/reset?token=abc123&keep=1");
    clearQueryParam("token");
    expect(window.location.search).toBe("?keep=1");
  });

  it("leaves history alone when the parameter is not present", () => {
    window.history.replaceState(null, "", "/reset?keep=1");
    const replace = vi.spyOn(window.history, "replaceState");
    clearQueryParam("token");
    expect(replace).not.toHaveBeenCalled();
  });
});
