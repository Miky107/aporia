import type { MaterialRecord } from "../../ports/materials-store.js";
import type { MaterialView } from "../../ports/materials.js";

/** Drops the fields a learner-facing response must not carry: owner, blob key and content hash. */
export function toMaterialView(record: MaterialRecord): MaterialView {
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
    chunkCount: record.chunkCount,
    summary: record.summary,
    outline: record.outline,
    createdAt: record.createdAt,
  };
}
