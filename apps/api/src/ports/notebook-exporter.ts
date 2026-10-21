import type { Page, PageRequest } from "../domain/cursor.js";
import type { EntryKind } from "../domain/notebook/entry.js";

/**
 * One notebook entry as it appears in a data export. Local to the notebook until the export bundle defines its own
 * section; closed entries stay in the export so the person sees what they retired.
 */
export interface NotebookExportEntry {
  readonly kind: EntryKind;
  readonly threadId: string | null;
  readonly momentId: string | null;
  readonly text: string;
  readonly createdAt: Date;
  readonly closed: boolean;
}

export interface NotebookExporter {
  /**
   * One page of the owner's notebook, closed entries included, oldest first by (createdAt, id). Pass nextCursor back in
   * the request to read the next page; it is null on the last one.
   */
  exportNotebookPage(ownerId: string, request: PageRequest): Promise<Page<NotebookExportEntry>>;
}
