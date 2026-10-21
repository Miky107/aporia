/** Format identifier written to manifest.json and to every export row. Documented in docs/engineering/export-format.md. */
export const EXPORT_FORMAT = "aporia-export/v1";

/** Job kind of the export bundle job; the payload carries the export row id. */
export const EXPORT_JOB_KIND = "export.bundle";

export interface ExportJobPayload {
  readonly exportId: string;
}

/** `partial` and `not-included` are stated in the manifest, so an export never claims more than it holds. */
export type SectionCoverage = "complete" | "partial" | "not-included";

export interface SectionContext {
  readonly ownerId: string;
  readonly signal: AbortSignal;
}

/** Records written as NDJSON to `<name>.ndjson`, one JSON object per line. */
export interface RecordSection {
  readonly kind: "records";
  readonly name: string;
  readonly coverage: SectionCoverage;
  readonly notes?: string;
  records(ctx: SectionContext): AsyncIterable<unknown>;
}

/** One raw entry whose name is `name` exactly (for example an attachment). */
export interface FileSection {
  readonly kind: "file";
  readonly name: string;
  readonly coverage: SectionCoverage;
  readonly notes?: string;
  bytes(ctx: SectionContext): AsyncIterable<Uint8Array>;
}

/** One file of a file set. The archive entry is `<section name>-<key>`, so `key` must be a valid entry-name suffix. */
export interface ExportFile {
  readonly key: string;
  readonly chunks: AsyncIterable<Uint8Array>;
}

/**
 * Many raw files, one archive entry each (ADR-025 section 1: the originals). Files are enumerated lazily and each one is
 * streamed when its entry is written, so no file is held whole and the set is never buffered.
 */
export interface FileSetSection {
  readonly kind: "files";
  readonly name: string;
  readonly coverage: SectionCoverage;
  readonly notes?: string;
  files(ctx: SectionContext): AsyncIterable<ExportFile>;
}

/** Sections are registered, not hard-coded: the bundle job reads whatever the composition root passes in. */
export type ExportSection = RecordSection | FileSection | FileSetSection;
