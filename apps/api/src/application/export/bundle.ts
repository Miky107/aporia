import type { ExportSection, SectionContext } from "../../ports/export.js";
import { buildManifest, type SectionReport } from "./manifest.js";
import { oneChunk } from "./one-chunk.js";
import { MANIFEST_FILE, sectionFileName } from "./section-registry.js";
import type { ZipEntry } from "./zip-writer.js";

export interface BundleRequest {
  readonly exportId: string;
  readonly ownerId: string;
  readonly generatedAt: Date;
  readonly signal: AbortSignal;
}

const encoder = new TextEncoder();

/**
 * The entries of one bundle, in order: each section's entries, then the manifest. Entries are produced lazily and their
 * contents are lazy generators, so nothing is read until the ZIP writer reaches the entry. A file set yields one entry
 * per file. The manifest is generated last, when every count is complete.
 */
export async function* bundleEntries(
  sections: readonly ExportSection[],
  request: BundleRequest,
): AsyncGenerator<ZipEntry> {
  const reports: SectionReport[] = sections.map((section) => ({
    section,
    file: sectionFileName(section),
    count: 0,
    bytes: 0,
  }));
  for (const report of reports) {
    yield* sectionEntries(report, request);
  }
  yield {
    name: MANIFEST_FILE,
    modified: request.generatedAt,
    content: manifestBytes(reports, request),
  };
}

async function* sectionEntries(
  report: SectionReport,
  request: BundleRequest,
): AsyncGenerator<ZipEntry> {
  const ctx: SectionContext = { ownerId: request.ownerId, signal: request.signal };
  const { section } = report;
  if (section.kind === "files") {
    for await (const file of section.files(ctx)) {
      request.signal.throwIfAborted();
      report.count += 1;
      const content = fileBytes(file.chunks, report, request.signal);
      yield { name: `${section.name}-${file.key}`, modified: request.generatedAt, content };
    }
    return;
  }
  const content =
    section.kind === "records"
      ? ndjsonLines(section.records(ctx), report, request.signal)
      : fileBytes(section.bytes(ctx), report, request.signal);
  yield { name: report.file, modified: request.generatedAt, content };
}

async function* ndjsonLines(
  records: AsyncIterable<unknown>,
  report: SectionReport,
  signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
  for await (const record of records) {
    signal.throwIfAborted();
    const line = encoder.encode(`${JSON.stringify(record)}\n`);
    report.count += 1;
    report.bytes += line.byteLength;
    yield line;
  }
}

async function* fileBytes(
  chunks: AsyncIterable<Uint8Array>,
  report: SectionReport,
  signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
  for await (const chunk of chunks) {
    signal.throwIfAborted();
    report.bytes += chunk.byteLength;
    yield chunk;
  }
}

/** The manifest is built on first read, after every section's counts are final. */
function manifestBytes(
  reports: readonly SectionReport[],
  request: BundleRequest,
): AsyncIterable<Uint8Array> {
  return oneChunk(() => {
    const manifest = buildManifest(request.exportId, request.generatedAt, reports);
    return encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`);
  });
}
