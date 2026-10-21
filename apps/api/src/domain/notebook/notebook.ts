import type { NotebookEntry } from "./entry.js";

/**
 * The sections of one thread's notebook, built from the projection. Predictions and justifications are kept by the
 * projection for review and summary, but the notebook contract shows only pins, explanations and open questions.
 */
export interface NotebookSections {
  /** Open pins: the figures the person marked, in pin order. */
  readonly discovered: readonly NotebookEntry[];
  /** The person's own explanations, oldest first. Never closed. */
  readonly explanations: readonly NotebookEntry[];
  /** Questions the person asked, open or already worked through (see entry.closedBy). */
  readonly pending: readonly NotebookEntry[];
}

export interface NotebookLine {
  readonly text: string;
  readonly momentId: string | null;
  readonly nodeId: string;
}

/** Node id of an entry on the notebook canvas: "m_<momentId>" for figures, "q_<eventId>" for questions. */
export function nodeIdFor(entry: NotebookEntry): string {
  if (entry.kind === "pin" && entry.momentId !== null) {
    return `m_${entry.momentId}`;
  }
  return `q_${entry.sourceEventId}`;
}

export function lineOf(entry: NotebookEntry, text: string): NotebookLine {
  return { text, momentId: entry.momentId, nodeId: nodeIdFor(entry) };
}

/**
 * Splits projected entries into notebook sections. Closed pins are left out; questions stay in pending so the reader
 * can see which ones were worked through.
 */
export function sectionsOf(entries: readonly NotebookEntry[]): NotebookSections {
  const open = entries.filter((entry) => entry.closedBy === null);
  return {
    discovered: open.filter((entry) => entry.kind === "pin"),
    explanations: sortOldestFirst(entries.filter((entry) => entry.kind === "explanation")),
    pending: entries.filter((entry) => entry.kind === "question"),
  };
}

/** Oldest first by (createdAt, sourceEventId): the order the explanations are paged in. */
export function sortOldestFirst(entries: readonly NotebookEntry[]): NotebookEntry[] {
  return [...entries].sort((a, b) => {
    const byTime = a.createdAt.getTime() - b.createdAt.getTime();
    if (byTime !== 0) {
      return byTime;
    }
    return compareIds(a.sourceEventId, b.sourceEventId);
  });
}

function compareIds(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
