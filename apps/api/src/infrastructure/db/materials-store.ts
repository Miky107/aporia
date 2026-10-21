import { sql, type SQL } from "drizzle-orm";
import { rowCountOf, rowsOf, withUserScope, type AporiaDriverDb, type AporiaTx } from "@aporia/db";
import type {
  ChunkInput,
  ChunkRef,
  CompleteMaterialInput,
  CreateMaterialResult,
  EmbeddedChunkRef,
  MaterialRecord,
  MaterialsStore,
  NewMaterial,
} from "../../ports/materials-store.js";
import type {
  MaterialKind,
  MaterialOrigin,
  MaterialOutlineNode,
  MaterialStatus,
} from "../../ports/materials.js";

// Adapter over materials.documents and materials.chunks (migration 0015). Every statement runs in a transaction that
// sets app.user_id, so row-level security confines it to the owner, and every statement also filters on owner_id so
// isolation does not rest on RLS alone. A completion (status, summary, outline and chunks) is one transaction.

type MaterialsTx = AporiaTx;

/** Chunks per multi-row INSERT. Ten bound parameters per row keeps each statement far below the protocol limit. */
const CHUNK_BATCH = 500;

// Raw SQL returns timestamptz as PostgreSQL text ("2026-10-20 12:01:00.5+00") or a Date, and bigint as a string or a
// bigint, depending on the driver.
type Stamp = Date | string;

type DocumentRow = {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly kind: string;
  readonly origin: string;
  readonly originUrl: string | null;
  readonly mime: string;
  readonly sizeBytes: number | string | bigint;
  readonly sha256: string;
  readonly blobKey: string;
  readonly status: string;
  readonly failureCode: string | null;
  readonly chunkCount: number;
  readonly summary: string | null;
  readonly outline: unknown;
  readonly createdAt: Stamp;
};

type ChunkRow = {
  readonly chunkId: string;
  readonly materialId: string;
  readonly title: string;
  readonly sectionPath: readonly string[];
  readonly page: number | null;
  readonly content: string;
};

type HitRow = ChunkRow & {
  readonly rank: number;
};

type EmbeddedRow = ChunkRow & {
  readonly keyVersion: number;
  readonly ciphertext: string;
  readonly model: string;
};

const documentColumns = sql`id, owner_id AS "ownerId", title, kind, origin, origin_url AS "originUrl", mime, size_bytes AS "sizeBytes", sha256, blob_key AS "blobKey", status, failure_code AS "failureCode", chunk_count AS "chunkCount", summary, outline, created_at AS "createdAt"`;

function toIso(value: Stamp): string {
  const date =
    value instanceof Date
      ? value
      : new Date(value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  return date.toISOString();
}

function toRecord(row: DocumentRow): MaterialRecord {
  return {
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    kind: row.kind as MaterialKind,
    origin: row.origin as MaterialOrigin,
    originUrl: row.originUrl,
    mime: row.mime,
    sizeBytes: Number(row.sizeBytes),
    sha256: row.sha256,
    blobKey: row.blobKey,
    status: row.status as MaterialStatus,
    failureCode: row.failureCode,
    chunkCount: row.chunkCount,
    summary: row.summary,
    outline: row.outline as readonly MaterialOutlineNode[],
    createdAt: toIso(row.createdAt),
  };
}

function toChunkRef(row: ChunkRow): ChunkRef {
  return {
    chunkId: row.chunkId,
    materialId: row.materialId,
    title: row.title,
    sectionPath: row.sectionPath,
    page: row.page,
    content: row.content,
  };
}

/** Runs `work` in one transaction with app.user_id set (transaction-local, so pooled connections never keep it). */
function scoped<T>(
  db: AporiaDriverDb,
  ownerId: string,
  work: (tx: MaterialsTx) => Promise<T>,
): Promise<T> {
  return withUserScope(db, ownerId, work);
}

async function insertOnce(
  tx: MaterialsTx,
  record: NewMaterial,
): Promise<MaterialRecord | undefined> {
  const rows = rowsOf<DocumentRow>(
    await tx.execute(sql`
    INSERT INTO materials.documents (id, owner_id, title, kind, origin, origin_url, mime, size_bytes, sha256, blob_key,
                                     status, created_at, updated_at)
    VALUES (${record.id}::uuid, ${record.ownerId}::uuid, ${record.title}, ${record.kind}, ${record.origin},
            ${record.originUrl}, ${record.mime}, ${record.sizeBytes}::bigint, ${record.sha256}, ${record.blobKey},
            'queued', ${record.createdAt}::timestamptz, ${record.createdAt}::timestamptz)
    ON CONFLICT (owner_id, sha256) DO NOTHING
    RETURNING ${documentColumns}`),
  );
  const row = rows[0];
  return row === undefined ? undefined : toRecord(row);
}

async function findByHash(
  tx: MaterialsTx,
  ownerId: string,
  sha256: string,
): Promise<MaterialRecord | undefined> {
  const rows = rowsOf<DocumentRow>(
    await tx.execute(sql`
    SELECT ${documentColumns} FROM materials.documents WHERE owner_id = ${ownerId}::uuid AND sha256 = ${sha256}`),
  );
  const row = rows[0];
  return row === undefined ? undefined : toRecord(row);
}

async function createOrFind(
  db: AporiaDriverDb,
  record: NewMaterial,
): Promise<CreateMaterialResult> {
  return scoped(db, record.ownerId, async (tx) => {
    // Two rounds cover the race where the conflicting row is removed between the insert and the lookup.
    for (let round = 0; round < 2; round++) {
      const inserted = await insertOnce(tx, record);
      if (inserted !== undefined) return { created: true, material: inserted };
      const existing = await findByHash(tx, record.ownerId, record.sha256);
      if (existing !== undefined) return { created: false, material: existing };
    }
    throw new Error("material insert conflicted with a row that could not be read back");
  });
}

function getOne(
  db: AporiaDriverDb,
  ownerId: string,
  materialId: string,
): Promise<MaterialRecord | undefined> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<DocumentRow>(
      await tx.execute(sql`
      SELECT ${documentColumns} FROM materials.documents
       WHERE id = ${materialId}::uuid AND owner_id = ${ownerId}::uuid`),
    );
    const row = rows[0];
    return row === undefined ? undefined : toRecord(row);
  });
}

function listOwned(
  db: AporiaDriverDb,
  ownerId: string,
  limit: number,
): Promise<readonly MaterialRecord[]> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<DocumentRow>(
      await tx.execute(sql`
      SELECT ${documentColumns} FROM materials.documents
       WHERE owner_id = ${ownerId}::uuid
       ORDER BY created_at DESC, id DESC
       LIMIT ${limit}::integer`),
    );
    return rows.map(toRecord);
  });
}

function markProcessing(db: AporiaDriverDb, ownerId: string, materialId: string): Promise<boolean> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<{ id: string }>(
      await tx.execute(sql`
      UPDATE materials.documents SET status = 'processing', updated_at = now()
       WHERE id = ${materialId}::uuid AND owner_id = ${ownerId}::uuid AND status = 'queued'
      RETURNING id`),
    );
    return rows.length > 0;
  });
}

function sectionPathArray(path: readonly string[]): SQL {
  if (path.length === 0) return sql`'{}'::text[]`;
  return sql`ARRAY[${sql.join(
    path.map((segment) => sql`${segment}`),
    sql`, `,
  )}]::text[]`;
}

function insertChunks(materialId: string, ownerId: string, batch: readonly ChunkInput[]): SQL {
  const rows = batch.map(
    (chunk) => sql`(
    ${materialId}::uuid, ${ownerId}::uuid, ${chunk.ordinal}::integer, ${sectionPathArray(chunk.sectionPath)},
    ${chunk.kind}, ${chunk.page}::integer, ${chunk.content}, ${chunk.embedding.keyVersion}::integer,
    ${chunk.embedding.ciphertext}, ${chunk.embedding.model})`,
  );
  return sql`
    INSERT INTO materials.chunks (document_id, owner_id, ordinal, section_path, kind, page, content,
                                  embedding_key_version, embedding_ciphertext, embedding_model)
    VALUES ${sql.join(rows, sql`, `)}`;
}

/** The document is updated first: when it is missing or foreign, nothing else runs and the call is a no-op. */
async function completeOne(
  db: AporiaDriverDb,
  ownerId: string,
  materialId: string,
  input: CompleteMaterialInput,
): Promise<void> {
  await scoped(db, ownerId, async (tx) => {
    const updated = rowCountOf(
      await tx.execute(sql`
      UPDATE materials.documents
         SET status = 'ready', summary = ${input.summary}, outline = ${JSON.stringify(input.outline)}::jsonb,
             chunk_count = ${input.chunks.length}::integer, updated_at = now()
       WHERE id = ${materialId}::uuid AND owner_id = ${ownerId}::uuid
      RETURNING id`),
    );
    if (updated === 0) return;
    await tx.execute(sql`
      DELETE FROM materials.chunks WHERE document_id = ${materialId}::uuid AND owner_id = ${ownerId}::uuid`);
    for (let start = 0; start < input.chunks.length; start += CHUNK_BATCH) {
      await tx.execute(
        insertChunks(materialId, ownerId, input.chunks.slice(start, start + CHUNK_BATCH)),
      );
    }
  });
}

async function failOne(
  db: AporiaDriverDb,
  ownerId: string,
  materialId: string,
  failureCode: string,
): Promise<void> {
  await scoped(db, ownerId, async (tx) => {
    await tx.execute(sql`
      UPDATE materials.documents SET status = 'failed', failure_code = ${failureCode}, updated_at = now()
       WHERE id = ${materialId}::uuid AND owner_id = ${ownerId}::uuid AND status IN ('queued', 'processing')`);
  });
}

function removeOne(
  db: AporiaDriverDb,
  ownerId: string,
  materialId: string,
): Promise<MaterialRecord | undefined> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<DocumentRow>(
      await tx.execute(sql`
      DELETE FROM materials.documents WHERE id = ${materialId}::uuid AND owner_id = ${ownerId}::uuid
      RETURNING ${documentColumns}`),
    );
    const row = rows[0];
    return row === undefined ? undefined : toRecord(row);
  });
}

function ftsSearch(
  db: AporiaDriverDb,
  ownerId: string,
  query: string,
  limit: number,
): Promise<readonly (ChunkRef & { readonly rank: number })[]> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<HitRow>(
      await tx.execute(sql`
      SELECT c.id AS "chunkId", c.document_id AS "materialId", d.title, to_jsonb(c.section_path) AS "sectionPath",
             c.page, c.content, ts_rank_cd(c.tsv, plainto_tsquery('simple', ${query})) AS rank
        FROM materials.chunks c
        JOIN materials.documents d ON d.id = c.document_id AND d.owner_id = c.owner_id
       WHERE c.owner_id = ${ownerId}::uuid AND d.status = 'ready'
         AND c.tsv @@ plainto_tsquery('simple', ${query})
       ORDER BY rank DESC, c.id
       LIMIT ${limit}::integer`),
    );
    return rows.map((row) => ({ ...toChunkRef(row), rank: row.rank }));
  });
}

function embeddedChunks(
  db: AporiaDriverDb,
  ownerId: string,
  limit: number,
): Promise<readonly EmbeddedChunkRef[]> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<EmbeddedRow>(
      await tx.execute(sql`
      SELECT c.id AS "chunkId", c.document_id AS "materialId", d.title, to_jsonb(c.section_path) AS "sectionPath",
             c.page, c.content, c.embedding_key_version AS "keyVersion", c.embedding_ciphertext AS ciphertext,
             c.embedding_model AS model
        FROM materials.chunks c
        JOIN materials.documents d ON d.id = c.document_id AND d.owner_id = c.owner_id
       WHERE c.owner_id = ${ownerId}::uuid AND d.status = 'ready'
       ORDER BY d.created_at DESC, d.id DESC, c.ordinal
       LIMIT ${limit}::integer`),
    );
    return rows.map((row) => ({
      ...toChunkRef(row),
      embedding: { keyVersion: row.keyVersion, ciphertext: row.ciphertext, model: row.model },
    }));
  });
}

function eraseOwned(db: AporiaDriverDb, ownerId: string): Promise<readonly string[]> {
  return scoped(db, ownerId, async (tx) => {
    const rows = rowsOf<{ blobKey: string }>(
      await tx.execute(sql`
      DELETE FROM materials.documents WHERE owner_id = ${ownerId}::uuid RETURNING blob_key AS "blobKey"`),
    );
    return rows.map((row) => row.blobKey);
  });
}

/**
 * Cross-owner on purpose: the orphan sweep runs as the system. It goes through materials.existing_blob_keys (migration
 * 0017, SECURITY DEFINER), which returns keys only, so this path never reads row content across owners.
 */
async function keysWithRowsOf(
  db: AporiaDriverDb,
  blobKeys: readonly string[],
): Promise<ReadonlySet<string>> {
  if (blobKeys.length === 0) return new Set();
  const keys = sql`ARRAY[${sql.join(
    blobKeys.map((key) => sql`${key}`),
    sql`, `,
  )}]::text[]`;
  const rows = rowsOf<{ blobKey: string }>(
    await db.execute(sql`
    SELECT blob_key AS "blobKey" FROM materials.existing_blob_keys(${keys})`),
  );
  return new Set(rows.map((row) => row.blobKey));
}

export function createDbMaterialsStore(db: AporiaDriverDb): MaterialsStore {
  return {
    createOrFind: (record) => createOrFind(db, record),
    get: (ownerId, materialId) => getOne(db, ownerId, materialId),
    list: (ownerId, limit) => listOwned(db, ownerId, limit),
    markProcessing: (ownerId, materialId) => markProcessing(db, ownerId, materialId),
    complete: (ownerId, materialId, input) => completeOne(db, ownerId, materialId, input),
    fail: (ownerId, materialId, failureCode) => failOne(db, ownerId, materialId, failureCode),
    remove: (ownerId, materialId) => removeOne(db, ownerId, materialId),
    ftsSearch: (ownerId, query, limit) => ftsSearch(db, ownerId, query, limit),
    embeddedChunks: (ownerId, limit) => embeddedChunks(db, ownerId, limit),
    eraseOwner: (ownerId) => eraseOwned(db, ownerId),
    keysWithRows: (blobKeys) => keysWithRowsOf(db, blobKeys),
  };
}
