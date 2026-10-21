import { describe, expect, it } from "vitest";
import type { PageRequest } from "../domain/cursor.js";
import type { RecordSection, SectionContext } from "../ports/export.js";
import type { NotebookExporter, NotebookExportEntry } from "../ports/notebook-exporter.js";
import { createNotebookExportSection } from "./notebook-export-section.js";

const CREATED = new Date("2026-10-20T10:00:00Z");

function entry(overrides: Partial<NotebookExportEntry>): NotebookExportEntry {
  return {
    kind: "pin",
    threadId: "thread-1",
    momentId: "moment-1",
    text: "A kept note",
    createdAt: CREATED,
    closed: false,
    ...overrides,
  };
}

// Serves the entries in pages. The cursor is the offset of the next page, which is enough to exercise the section.
function stubExporter(entries: readonly NotebookExportEntry[]): {
  exporter: NotebookExporter;
  asked: string[];
  requests: PageRequest[];
} {
  const asked: string[] = [];
  const requests: PageRequest[] = [];
  const exporter: NotebookExporter = {
    exportNotebookPage: (ownerId, request) => {
      asked.push(ownerId);
      requests.push(request);
      const start = request.cursor === null ? 0 : Number(request.cursor);
      const next = start + request.limit < entries.length ? String(start + request.limit) : null;
      return Promise.resolve({
        items: entries.slice(start, start + request.limit),
        nextCursor: next,
      });
    },
  };
  return { exporter, asked, requests };
}

function contextFor(
  ownerId: string,
  signal: AbortSignal = new AbortController().signal,
): SectionContext {
  return { ownerId, signal };
}

async function collect(section: RecordSection, ctx: SectionContext): Promise<unknown[]> {
  const out: unknown[] = [];
  for await (const record of section.records(ctx)) out.push(record);
  return out;
}

describe("the notebook export section", () => {
  it("is a partial records section named notebook, with its coverage stated", () => {
    const { exporter } = stubExporter([]);
    const section = createNotebookExportSection({ exporter });
    expect(section).toMatchObject({ kind: "records", name: "notebook", coverage: "partial" });
    expect(section.notes).toContain("Review items");
  });

  it("writes every entry, closed ones included, with dates as ISO text", async () => {
    const { exporter } = stubExporter([
      entry({}),
      entry({ kind: "question", momentId: null, closed: true, text: "Retired" }),
    ]);
    const section = createNotebookExportSection({ exporter });

    const records = await collect(section, contextFor("owner-1"));
    expect(records).toEqual([
      {
        kind: "pin",
        threadId: "thread-1",
        momentId: "moment-1",
        text: "A kept note",
        createdAt: "2026-10-20T10:00:00.000Z",
        closed: false,
      },
      {
        kind: "question",
        threadId: "thread-1",
        momentId: null,
        text: "Retired",
        createdAt: "2026-10-20T10:00:00.000Z",
        closed: true,
      },
    ]);
  });
});

describe("the notebook export section: paging and access", () => {
  it("reads every page of a long notebook and writes each entry once, in order", async () => {
    const entries = Array.from({ length: 250 }, (_, index) =>
      entry({ text: `note ${String(index)}` }),
    );
    const { exporter, requests } = stubExporter(entries);
    const section = createNotebookExportSection({ exporter });

    const records = await collect(section, contextFor("owner-1"));
    expect(records).toHaveLength(250);
    expect(records.map((record) => (record as { text: string }).text)).toEqual(
      entries.map((item) => item.text),
    );
    expect(requests.map((request) => request.cursor)).toEqual([null, "100", "200"]);
    expect(requests.every((request) => request.limit === 100)).toBe(true);
  });

  it("reads only the owner's notebook", async () => {
    const { exporter, asked } = stubExporter([]);
    const section = createNotebookExportSection({ exporter });

    await collect(section, contextFor("owner-7"));
    expect(asked).toEqual(["owner-7"]);
  });

  it("stops writing when the export is aborted", async () => {
    const { exporter } = stubExporter([entry({})]);
    const section = createNotebookExportSection({ exporter });
    const controller = new AbortController();
    controller.abort();

    await expect(collect(section, contextFor("owner-1", controller.signal))).rejects.toThrow();
  });
});
