import type { SessionEvent } from "@aporia/core/generated";
import type { SessionEventStore } from "../ports/session-events.js";
import { seqOf } from "./timeline.js";

export const READ_PAGE_SIZE = 500;

/**
 * Every streamed event of a session, ascending, read in keyset pages through `after`. Stops on the first short page.
 * Throws when a page does not advance the cursor: a store that repeats or drops seq would otherwise loop forever.
 */
export async function readAllEvents(
  store: Pick<SessionEventStore, "after">,
  sessionId: string,
  pageSize: number = READ_PAGE_SIZE,
): Promise<readonly SessionEvent[]> {
  const all: SessionEvent[] = [];
  let cursor = -1;
  for (;;) {
    const page = await store.after(sessionId, cursor, pageSize);
    all.push(...page);
    if (page.length < pageSize) return all;
    const last = page[page.length - 1];
    const lastSeq = last === undefined ? undefined : seqOf(last);
    if (lastSeq === undefined || lastSeq <= cursor)
      throw new Error(`event page does not advance past seq ${String(cursor)}`);
    cursor = lastSeq;
  }
}
