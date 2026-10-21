import type { BlobStore } from "../../ports/blob-store.js";
import type {
  ExportFile,
  FileSetSection,
  RecordSection,
  SectionContext,
} from "../../ports/export.js";
import type { MaterialRecord, MaterialsStore } from "../../ports/materials-store.js";
import type { MaterialOutlineNode } from "../../ports/materials.js";
import { type OriginalCipher, originalAad } from "./originals.js";

/** Upper bound of materials read for one export. The store lists without a cursor, so the bound is explicit. */
export const EXPORT_MATERIAL_LIMIT = 10_000;

const NOTES =
  "Metadata, summary and outline of each material. Text chunks and embeddings are derived and are not exported (ADR-042). " +
  "The original file of each material is in materials-original-<id>.bin.";

const ORIGINALS_NOTES =
  "One entry per material that has a stored original, named materials-original-<id>.bin, holding the file as uploaded " +
  "(ADR-025 section 1). Materials without a stored original have no entry.";

/** One material as the bundle carries it. Chunks, embeddings, the blob key and the content hash are left out. */
export interface MaterialExportRecord {
  readonly id: string;
  readonly title: string;
  readonly kind: MaterialRecord["kind"];
  readonly origin: MaterialRecord["origin"];
  readonly originUrl: string | null;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly status: MaterialRecord["status"];
  readonly failureCode: string | null;
  readonly summary: string | null;
  readonly outline: readonly MaterialOutlineNode[];
  readonly createdAt: string;
}

export interface MaterialsExportDeps {
  readonly store: Pick<MaterialsStore, "list">;
}

/** The `materials` records section of the export bundle (ADR-042). Coverage is partial: the originals are in their own file set. */
export function createMaterialsExportSection(deps: MaterialsExportDeps): RecordSection {
  return {
    kind: "records",
    name: "materials",
    coverage: "partial",
    notes: NOTES,
    records: (ctx) => materialRecords(deps, ctx),
  };
}

async function* materialRecords(
  deps: MaterialsExportDeps,
  ctx: SectionContext,
): AsyncGenerator<MaterialExportRecord> {
  for (const record of await deps.store.list(ctx.ownerId, EXPORT_MATERIAL_LIMIT)) {
    ctx.signal.throwIfAborted();
    yield toExportRecord(record);
  }
}

export interface MaterialOriginalsExportDeps {
  readonly store: Pick<MaterialsStore, "list">;
  readonly blobs: BlobStore;
  readonly originals: OriginalCipher;
}

/**
 * The `materials-original` file set: one archive entry per material, `materials-original-<id>.bin`, holding the original
 * as plaintext (ADR-025 section 1). The stored blob is sealed, so each file is opened under its owner and material AAD
 * and streamed straight into its entry. A material with no stored blob is skipped. A blob that cannot be opened makes
 * the export fail, since the entry would otherwise be silently wrong.
 */
export function createMaterialOriginalsSection(deps: MaterialOriginalsExportDeps): FileSetSection {
  return {
    kind: "files",
    name: "materials-original",
    coverage: "partial",
    notes: ORIGINALS_NOTES,
    files: (ctx) => originalFiles(deps, ctx),
  };
}

async function* originalFiles(
  deps: MaterialOriginalsExportDeps,
  ctx: SectionContext,
): AsyncGenerator<ExportFile> {
  for (const record of await deps.store.list(ctx.ownerId, EXPORT_MATERIAL_LIMIT)) {
    ctx.signal.throwIfAborted();
    const blob = await deps.blobs.open(record.blobKey);
    if (blob === undefined) continue;
    yield {
      key: `${record.id}.bin`,
      chunks: deps.originals.open(originalAad(ctx.ownerId, record.id), blob.chunks),
    };
  }
}

function toExportRecord(record: MaterialRecord): MaterialExportRecord {
  return {
    id: record.id,
    title: record.title,
    kind: record.kind,
    origin: record.origin,
    originUrl: record.originUrl,
    mime: record.mime,
    sizeBytes: record.sizeBytes,
    status: record.status,
    failureCode: record.failureCode,
    summary: record.summary,
    outline: record.outline,
    createdAt: record.createdAt,
  };
}
