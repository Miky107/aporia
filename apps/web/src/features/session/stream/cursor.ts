// Resume cursor for manual reconnects. EventSource cannot send a Last-Event-ID header
// when we reopen it ourselves, so the last seen seq travels as a query parameter.
// The asyncapi contract does not define resume yet (see the Phase 0 report).
export const RESUME_PARAM = "lastEventId";

const PLACEHOLDER_ORIGIN = "http://placeholder.invalid";

export function withResumeCursor(url: string, lastSeq: number | null): string {
  if (lastSeq === null) {
    return url;
  }
  const parsed = new URL(url, PLACEHOLDER_ORIGIN);
  parsed.searchParams.set(RESUME_PARAM, String(lastSeq));
  return url.startsWith("/") ? `${parsed.pathname}${parsed.search}` : parsed.toString();
}

/** Events with seq <= lastSeq were already delivered (replay after reconnect). */
export function isNewerThan(lastSeq: number | null, seq: number): boolean {
  return lastSeq === null || seq > lastSeq;
}
