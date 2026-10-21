import { readCurrentThreadId } from "../features/thread/threadPersistence";
import type { KeyValueStorage } from "../features/thread/threadPersistence";

/** In-app pages besides the conversation. Like the auth pages, they are reached with full page loads. */
export const APP_ROUTES = {
  home: "/",
  library: "/library",
  review: "/review",
  settings: "/settings",
  account: "/account",
  notebook: "/notebook",
  path: "/path",
} as const;

export type AppRoute = (typeof APP_ROUTES)[keyof typeof APP_ROUTES];

/** Pages that belong to one thread carry its id in `?thread=`. */
export function threadHref(route: AppRoute, threadId: string): string {
  return `${route}?thread=${encodeURIComponent(threadId)}`;
}

/** The thread a thread page shows: `?thread=` when present, else the thread that was current at the last visit. */
export function pageThreadId(
  search: string = window.location.search,
  storage: KeyValueStorage = window.localStorage,
): string | null {
  const fromUrl = new URLSearchParams(search).get("thread");
  if (fromUrl !== null && fromUrl !== "") {
    return fromUrl;
  }
  return readCurrentThreadId(storage);
}
