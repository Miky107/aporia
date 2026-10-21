import { pageOldestFirst } from "../../domain/cursor.js";
import type { NotebookEntry } from "../../domain/notebook/entry.js";
import type { NotebookExporter, NotebookExportEntry } from "../../ports/notebook-exporter.js";
import type { MemoryTables } from "./tables.js";

/** One page of the owner's projection, closed entries included, oldest first by (createdAt, id). */
export function createMemoryNotebookExporter(tables: MemoryTables): NotebookExporter {
  return {
    exportNotebookPage: (ownerId, request) => {
      const entries = tables.notebooks.get(ownerId)?.entries ?? [];
      // The memory projection has no entry ULID, so (kind, sourceEventId) is the tie breaker; it is unique per entry.
      const keyed = entries.map((entry) => ({
        item: entry,
        createdAt: entry.createdAt,
        id: `${entry.sourceEventId}/${entry.kind}`,
      }));
      const page = pageOldestFirst(keyed, request);
      return Promise.resolve({
        items: page.items.map((keyedEntry) => toExportEntry(keyedEntry.item)),
        nextCursor: page.nextCursor,
      });
    },
  };
}

function toExportEntry(entry: NotebookEntry): NotebookExportEntry {
  return {
    kind: entry.kind,
    threadId: entry.threadId,
    momentId: entry.momentId,
    text: entry.text,
    createdAt: entry.createdAt,
    closed: entry.closedBy !== null,
  };
}
