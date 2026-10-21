import { EXPORT_FORMAT, type ExportSection, type SectionCoverage } from "../../ports/export.js";

/**
 * What one section reported while it streamed: records counted; for a file section, bytes; for a file set, files counted
 * and bytes.
 */
export interface SectionReport {
  readonly section: ExportSection;
  readonly file: string;
  count: number;
  bytes: number;
}

export interface ManifestSection {
  readonly name: string;
  /** For a file set this is the pattern `<name>-*`, since its entries are named per file. */
  readonly file: string;
  readonly kind: "records" | "file" | "files";
  readonly coverage: SectionCoverage;
  readonly count?: number;
  readonly bytes?: number;
  readonly notes?: string;
}

/** manifest.json of aporia-export/v1. Written last, so its counts describe what the other entries hold. */
export interface Manifest {
  readonly format: typeof EXPORT_FORMAT;
  readonly exportId: string;
  readonly generatedAt: string;
  readonly sections: readonly ManifestSection[];
}

export function buildManifest(
  exportId: string,
  generatedAt: Date,
  reports: readonly SectionReport[],
): Manifest {
  return {
    format: EXPORT_FORMAT,
    exportId,
    generatedAt: generatedAt.toISOString(),
    sections: reports.map(manifestSection),
  };
}

function manifestSection(report: SectionReport): ManifestSection {
  const { section, file } = report;
  const measure =
    section.kind === "records"
      ? { count: report.count }
      : section.kind === "files"
        ? { count: report.count, bytes: report.bytes }
        : { bytes: report.bytes };
  const notes = section.notes === undefined ? {} : { notes: section.notes };
  return {
    name: section.name,
    file,
    kind: section.kind,
    coverage: section.coverage,
    ...measure,
    ...notes,
  };
}
