import type { Repositories } from "@aporia/db";
import type { NotebookExportEntry, NotebookExporter } from "../../ports/notebook-exporter.js";

/** One keyset page of the learner's notebook, closed entries included, oldest first by (createdAt, id). */
export function createDbNotebookExporter(repos: Pick<Repositories, "notebook">): NotebookExporter {
  return {
    exportNotebookPage: async (ownerId, request) => {
      const page = await repos.notebook.listEntriesPage(ownerId, request);
      return {
        items: page.items.map((row): NotebookExportEntry => ({
          kind: row.kind,
          threadId: row.threadId,
          momentId: row.momentId,
          text: row.text,
          createdAt: row.createdAt,
          closed: row.resolvedByEventId !== null,
        })),
        nextCursor: page.nextCursor,
      };
    },
  };
}
