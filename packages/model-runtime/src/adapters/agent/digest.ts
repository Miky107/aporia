const KEPT_REPLIES = 3;
const REPLY_CHARS = 600;

/** Keeps the last few replies of a thread, flattened and truncated. Replies are output only, never learner input. */
export function pushDigest(digest: readonly string[], reply: string): readonly string[] {
  const flat = reply.replace(/\s+/gu, " ").trim();
  const clipped = flat.length > REPLY_CHARS ? `${flat.slice(0, REPLY_CHARS)}...` : flat;
  return [...digest, clipped].slice(-KEPT_REPLIES);
}

/** Mechanical summary sent once when a session is restarted. No model call produces it. */
export function restoreNotice(digest: readonly string[]): string {
  const lines = digest.map((entry, i) => `${String(i + 1)}. ${entry}`);
  return [
    "The earlier agent session for this thread was reset. Its last results, oldest first, truncated:",
    ...lines,
  ].join("\n");
}
