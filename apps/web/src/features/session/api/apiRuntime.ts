// Where the API lives and how a request proves who sends it. Hosted web: the same-origin dev proxy at /api and the
// session cookie. Desktop (Tauri): the loopback API the shell started, with its per-launch bearer token and no
// cookies (ADR-046 §2). Every API call goes through this module, so no call site decides between the two.
import { getDesktopRuntime } from "../../../../../desktop/web-bridge/runtime";
import type { DesktopRuntime } from "../../../../../desktop/web-bridge/runtime";

export { isTauriShell } from "../../../../../desktop/web-bridge/runtime";

/** The OpenAPI server base is /v1; the browser reaches it through the dev proxy at /api (vite.config.ts). */
export const API_BASE_PATH = "/api/v1";
const API_VERSION_PATH = "/v1";

let desktop: DesktopRuntime | null = null;

/**
 * Resolves the runtime once, before the first render. Outside the Tauri shell it resolves to hosted mode; inside it,
 * it rejects when the shell could not start the API, so the caller can say why. The token stays in memory only.
 */
export async function initApiRuntime(
  load: () => Promise<DesktopRuntime | null> = getDesktopRuntime,
): Promise<void> {
  desktop = await load();
}

/** Replaces the runtime directly. Tests use it to switch between hosted and desktop. */
export function setApiRuntime(runtime: DesktopRuntime | null): void {
  desktop = runtime;
}

/** True inside the desktop shell: one local learner, no accounts, loopback API. */
export function isDesktopRuntime(): boolean {
  return desktop !== null;
}

/** The full URL of an API path given relative to the /v1 base (for example "/settings/providers"). */
export function apiUrl(path: string): string {
  return desktop === null ? API_BASE_PATH + path : desktop.apiBaseUrl + API_VERSION_PATH + path;
}

/** Hosted: the API's absolute stream URL mapped onto the same-origin proxy. Desktop: the loopback origin. */
export function apiStreamUrl(pathAndSearch: string): string {
  return desktop === null ? `/api${pathAndSearch}` : desktop.apiBaseUrl + pathAndSearch;
}

/** The bearer header in the desktop runtime; empty in hosted mode, where the cookie carries the session. */
export function apiAuthHeaders(): Readonly<Record<string, string>> {
  return desktop === null ? {} : { authorization: `Bearer ${desktop.token}` };
}

/**
 * Adds the runtime's credentials to a request. Hosted: the session cookie (credentials: include), no header.
 * Desktop: the bearer token and no cookies at all.
 */
export function withApiAuth(init: RequestInit = {}): RequestInit {
  if (desktop === null) {
    return { ...init, credentials: "include" };
  }
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${desktop.token}`);
  return { ...init, headers, credentials: "omit" };
}

/** The one place a fetch to the API is made: runtime URL plus runtime credentials. */
export function apiFetch(
  fetchImpl: (input: string, init?: RequestInit) => Promise<Response>,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetchImpl(apiUrl(path), withApiAuth(init));
}

/** The same credentials for an XMLHttpRequest (uploads with progress). Call after open(). */
export function authorizeXhr(xhr: XMLHttpRequest): void {
  if (desktop === null) {
    xhr.withCredentials = true;
    return;
  }
  xhr.setRequestHeader("authorization", `Bearer ${desktop.token}`);
}
