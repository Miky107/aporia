import type { RecordSection, SectionContext } from "../ports/export.js";
import type { NotebookExporter, NotebookExportEntry } from "../ports/notebook-exporter.js";

/** Review items, review answers and thread summaries are not in this section yet, so coverage stays partial. */
const NOTES =
  "Notebook entries you kept, closed ones included, with the thread and moment they came from. Review items, review answers and thread summaries are not included.";

/** One notebook entry as the bundle carries it. The text is the learner's own kept note; no ids beyond the links are added. */
export interface NotebookExportRecord {
  readonly kind: NotebookExportEntry["kind"];
  readonly threadId: string | null;
  readonly momentId: string | null;
  readonly text: string;
  readonly createdAt: string;
  readonly closed: boolean;
}

/** Entries read per page. The section never holds more than one page of the notebook in memory. */
const PAGE_SIZE = 100;

export interface NotebookExportSectionDeps {
  readonly exporter: Pick<NotebookExporter, "exportNotebookPage">;
}

/** The `notebook` records section of the export bundle (ADR-024). Partial until review and summaries are exported too. */
export function createNotebookExportSection(deps: NotebookExportSectionDeps): RecordSection {
  return {
    kind: "records",
    name: "notebook",
    coverage: "partial",
    notes: NOTES,
    records: (ctx) => notebookRecords(deps, ctx),
  };
}

async function* notebookRecords(
  deps: NotebookExportSectionDeps,
  ctx: SectionContext,
): AsyncGenerator<NotebookExportRecord> {
  let cursor: string | null = null;
  do {
    ctx.signal.throwIfAborted();
    const page = await deps.exporter.exportNotebookPage(ctx.ownerId, { limit: PAGE_SIZE, cursor });
    for (const entry of page.items) {
      ctx.signal.throwIfAborted();
      yield toRecord(entry);
    }
    cursor = page.nextCursor;
  } while (cursor !== null);
}

function toRecord(entry: NotebookExportEntry): NotebookExportRecord {
  return {
    kind: entry.kind,
    threadId: entry.threadId,
    momentId: entry.momentId,
    text: entry.text,
    createdAt: entry.createdAt.toISOString(),
    closed: entry.closed,
  };
}
