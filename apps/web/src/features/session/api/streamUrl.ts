import { apiStreamUrl } from "./apiRuntime";

// Vite dev proxy (vite.config.ts): /api/* goes to the local API with the /api prefix stripped.
const PROXY_PREFIX = "/api";
const PLACEHOLDER_ORIGIN = "http://placeholder.invalid";

/**
 * Maps the api's streamUrl, which is absolute (`${origin}/v1/sessions/:id/stream`, with the api's own host),
 * onto the same-origin proxy path so EventSource goes through the dev proxy instead of straight to the api.
 */
export function toProxiedStreamPath(streamUrl: string): string {
  const { pathname, search } = new URL(streamUrl, PLACEHOLDER_ORIGIN);
  return `${PROXY_PREFIX}${pathname}${search}`;
}

/**
 * The URL to open for a session stream: the same-origin proxy in hosted mode, the loopback API on the desktop.
 * Authentication rides on the session cookie or the bearer header, never on the URL.
 */
export function resolveStreamUrl(streamUrl: string): string {
  const { pathname, search } = new URL(streamUrl, PLACEHOLDER_ORIGIN);
  return apiStreamUrl(`${pathname}${search}`);
}
