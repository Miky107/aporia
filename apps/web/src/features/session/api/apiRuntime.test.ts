import { afterEach, describe, expect, it, vi } from "vitest";

import {
  apiFetch,
  apiStreamUrl,
  apiUrl,
  authorizeXhr,
  initApiRuntime,
  isDesktopRuntime,
  setApiRuntime,
  withApiAuth,
} from "./apiRuntime";
import { sendRequest } from "./http";

const DESKTOP = { apiBaseUrl: "http://127.0.0.1:47011", token: "launch-token-123" };

function recorder() {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchImpl = (url: string, init?: RequestInit): Promise<Response> => {
    calls.push({ url, init });
    return Promise.resolve(new Response("{}", { status: 200 }));
  };
  return { calls, fetchImpl };
}

const authOf = (init: RequestInit | undefined): string | null =>
  new Headers(init?.headers).get("authorization");

afterEach(() => {
  setApiRuntime(null);
});

describe("hosted web (no Tauri shell)", () => {
  it("uses the same-origin proxy and the session cookie, with no authorization header", async () => {
    const { calls, fetchImpl } = recorder();
    await apiFetch(fetchImpl, "/settings/providers", { method: "GET" });
    expect(isDesktopRuntime()).toBe(false);
    expect(calls[0]?.url).toBe("/api/v1/settings/providers");
    expect(calls[0]?.init?.credentials).toBe("include");
    expect(authOf(calls[0]?.init)).toBeNull();
    expect(apiStreamUrl("/v1/sessions/s1/stream?after=3")).toBe(
      "/api/v1/sessions/s1/stream?after=3",
    );
  });

  it("resolves to hosted mode when the runtime loader finds no shell", async () => {
    await initApiRuntime(() => Promise.resolve(null));
    expect(isDesktopRuntime()).toBe(false);
  });
});

describe("desktop runtime (Tauri)", () => {
  it("sends the bearer to the loopback base URL on every call and never a cookie", async () => {
    await initApiRuntime(() => Promise.resolve(DESKTOP));
    const { calls, fetchImpl } = recorder();
    await apiFetch(fetchImpl, "/settings/providers", { headers: { accept: "application/json" } });
    expect(isDesktopRuntime()).toBe(true);
    expect(calls[0]?.url).toBe("http://127.0.0.1:47011/v1/settings/providers");
    expect(calls[0]?.init?.credentials).toBe("omit");
    expect(authOf(calls[0]?.init)).toBe("Bearer launch-token-123");
    expect(new Headers(calls[0]?.init?.headers).get("accept")).toBe("application/json");
  });

  it("goes through the shared client, so feature requests carry the bearer too", async () => {
    setApiRuntime(DESKTOP);
    const { calls, fetchImpl } = recorder();
    await sendRequest(
      { method: "POST", path: "/threads", body: { a: 1 }, okStatuses: [200] },
      fetchImpl,
    );
    expect(calls[0]?.url).toBe(`${DESKTOP.apiBaseUrl}/v1/threads`);
    expect(authOf(calls[0]?.init)).toBe("Bearer launch-token-123");
    expect(calls[0]?.init?.body).toBe('{"a":1}');
  });

  it("keeps the token out of URLs and puts it on uploads and streams by header", () => {
    setApiRuntime(DESKTOP);
    expect(apiUrl("/materials")).not.toContain(DESKTOP.token);
    expect(apiStreamUrl("/v1/sessions/s1/stream")).toBe(
      `${DESKTOP.apiBaseUrl}/v1/sessions/s1/stream`,
    );
    expect(authOf(withApiAuth({ headers: { accept: "text/event-stream" } }))).toBe(
      "Bearer launch-token-123",
    );
    const xhr = { setRequestHeader: vi.fn(), withCredentials: false };
    authorizeXhr(xhr as unknown as XMLHttpRequest);
    expect(xhr.setRequestHeader).toHaveBeenCalledWith("authorization", "Bearer launch-token-123");
    expect(xhr.withCredentials).toBe(false);
  });

  it("lets a failed shell start surface to the caller", async () => {
    await expect(initApiRuntime(() => Promise.reject(new Error("sidecar down")))).rejects.toThrow();
  });
});
