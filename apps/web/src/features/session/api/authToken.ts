// Local-development auth. The token is inlined by Vite at build time (VITE_API_TOKEN in apps/web/.env.local),
// so it is visible to anyone who can load the bundle. Development only.

const PLACEHOLDER_ORIGIN = "http://placeholder.invalid";
const ABSOLUTE_URL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu;

/** Trims the raw env value; blank or missing means no token is configured. */
export function resolveApiToken(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

/** The configured dev token, or undefined when VITE_API_TOKEN is unset. */
export const apiToken: string | undefined = resolveApiToken(import.meta.env.VITE_API_TOKEN);

/** Authorization header for a request; empty when no token is configured. */
export function authHeaders(token: string | undefined): Record<string, string> {
  return token === undefined ? {} : { authorization: `Bearer ${token}` };
}

/**
 * Appends `access_token` (RFC 6750 section 2.3) for clients that cannot send headers, such as EventSource.
 * Replaces an existing access_token and keeps the other query parameters and the fragment.
 * Relative URLs must be root-relative (start with "/") so they keep their meaning.
 */
export function withAccessToken(url: string, token: string | undefined): string {
  if (token === undefined) return url;
  const target = new URL(url, PLACEHOLDER_ORIGIN);
  target.searchParams.set("access_token", token);
  if (ABSOLUTE_URL.test(url)) return target.toString();
  return `${target.pathname}${target.search}${target.hash}`;
}
