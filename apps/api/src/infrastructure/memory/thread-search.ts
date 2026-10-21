import { sortByRecentActivity, type Thread, type ThreadState } from "../../domain/thread/thread.js";
import type { ThreadSearchQuery } from "../../ports/repositories.js";
import type { MemoryTables } from "./tables.js";

/** Without a state, archived threads are left out; a given state selects exactly that state. */
export function matchesState(thread: Thread, state: ThreadState | undefined): boolean {
  return state === undefined ? thread.state !== "archived" : thread.state === state;
}

/** The query's words, lowercased. Empty when the query is blank. */
function wordsOf(query: string): readonly string[] {
  return query
    .toLowerCase()
    .split(/\s+/u)
    .filter((word) => word.length > 0);
}

/**
 * Memory counterpart of the db full-text search. Every query word must occur, case-insensitively, in the title or in the
 * rolling summary. Matching is by substring, which is looser than the db token match; this only serves local tests.
 */
export function searchOwnedThreads(
  tables: MemoryTables,
  ownerId: string,
  input: ThreadSearchQuery,
): readonly Thread[] {
  const words = wordsOf(input.query);
  if (words.length === 0) return [];
  const summaries = tables.summaries.get(ownerId);
  const candidates = (tables.threadsByOwner.get(ownerId) ?? []).filter((thread) =>
    matchesState(thread, input.state),
  );
  const matches = candidates.filter((thread) => {
    const haystack = `${thread.title}\n${summaries?.get(thread.id)?.text ?? ""}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  return sortByRecentActivity(matches).slice(0, input.limit);
}
