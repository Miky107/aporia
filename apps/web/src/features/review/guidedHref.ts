import { APP_ROUTES, threadHref } from "../../app/routes";

/** Where "reopen together" goes: the conversation, opened on the challenge's thread (`/?thread=<id>`). */
export function guidedHref(threadId: string): string {
  return threadHref(APP_ROUTES.home, threadId);
}
