/** Paths of the auth pages. The app has no router, so the mount in apps/web/src/app/ matches these. */
export const AUTH_ROUTES = {
  login: "/login",
  signup: "/signup",
  forgot: "/forgot",
  reset: "/reset",
  verify: "/verify",
  sessions: "/sessions",
} as const;

/** Where a learner lands after signing in when no `next` was given. */
export const HOME_PATH = "/";

/**
 * Accepts only a same-site absolute path as a post-sign-in target. `//host` and `/\host` are protocol-relative
 * on some browsers, so they fall back to the home path along with anything that is not a path at all.
 */
export function safeNext(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || !raw.startsWith("/")) {
    return HOME_PATH;
  }
  if (raw.startsWith("//") || raw.startsWith("/\\")) {
    return HOME_PATH;
  }
  return raw;
}

/** A query parameter of the current location, or null when absent. */
export function queryParam(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

/**
 * The one-time token from the address bar, or null when absent or empty. This only reads; call
 * clearQueryParam afterwards so the token leaves the address bar and the history.
 */
export function tokenFromUrl(): string | null {
  const value = queryParam("token");
  return value === null || value === "" ? null : value;
}

/** Removes a query parameter from the address bar without a reload. */
export function clearQueryParam(name: string): void {
  const url = new URL(window.location.href);
  if (url.searchParams.has(name)) {
    url.searchParams.delete(name);
    window.history.replaceState(null, "", url.toString());
  }
}
