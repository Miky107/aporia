import type {
  MaterialKind,
  MaterialOrigin,
  MaterialOutlineNode,
  MaterialStatus,
} from "./materials.js";
import type { ParsedBlockKind } from "./document-parser.js";

/** Store-level record. Carries the blob key and content hash, which the public view omits. */
export interface MaterialRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly kind: MaterialKind;
  readonly origin: MaterialOrigin;
  readonly originUrl: string | null;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly blobKey: string;
  readonly status: MaterialStatus;
  readonly failureCode: string | null;
  readonly chunkCount: number;
  readonly summary: string | null;
  readonly outline: readonly MaterialOutlineNode[];
  readonly createdAt: string;
}

export interface NewMaterial {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly kind: MaterialKind;
  readonly origin: MaterialOrigin;
  readonly originUrl: string | null;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly blobKey: string;
  readonly createdAt: string;
}

/** An embedding sealed with the learner's FieldCipher. The store never sees the plaintext vector. */
export interface SealedVector {
  readonly keyVersion: number;
  readonly ciphertext: string;
  readonly model: string;
}

export interface ChunkInput {
  readonly ordinal: number;
  readonly sectionPath: readonly string[];
  readonly kind: ParsedBlockKind;
  readonly page: number | null;
  readonly content: string;
  readonly embedding: SealedVector;
}

export interface CompleteMaterialInput {
  readonly summary: string | null;
  readonly outline: readonly MaterialOutlineNode[];
  readonly chunks: readonly ChunkInput[];
}

export interface CreateMaterialResult {
  /** False when the owner already had a material with the same SHA-256 (dedupe). The existing row is returned. */
  readonly created: boolean;
  readonly material: MaterialRecord;
}

/** A passage as the search legs see it, without its embedding. */
export interface ChunkRef {
  readonly chunkId: string;
  readonly materialId: string;
  readonly title: string;
  readonly sectionPath: readonly string[];
  readonly page: number | null;
  readonly content: string;
}

export interface EmbeddedChunkRef extends ChunkRef {
  readonly embedding: SealedVector;
}

/**
 * Owner-scoped persistence for materials. Every method takes the owner explicitly and must enforce it in the storage
 * layer as well (RLS in the database adapter), so a missing filter in a caller cannot leak rows.
 */
export interface MaterialsStore {
  /** Inserts a queued material, or returns the owner's existing material with the same sha256. */
  createOrFind(record: NewMaterial): Promise<CreateMaterialResult>;
  get(ownerId: string, materialId: string): Promise<MaterialRecord | undefined>;
  list(ownerId: string, limit: number): Promise<readonly MaterialRecord[]>;
  /** Moves queued to processing. Returns false when the material is gone or not queued (idempotent retries). */
  markProcessing(ownerId: string, materialId: string): Promise<boolean>;
  /** Replaces all chunks and sets status ready in one transaction. */
  complete(ownerId: string, materialId: string, input: CompleteMaterialInput): Promise<void>;
  fail(ownerId: string, materialId: string, failureCode: string): Promise<void>;
  /** Deletes the row (chunks cascade). Returns the removed record so the caller can delete its blob. */
  remove(ownerId: string, materialId: string): Promise<MaterialRecord | undefined>;
  /** Full-text leg. Ranked by ts_rank, best first, at most `limit` rows. */
  ftsSearch(
    ownerId: string,
    query: string,
    limit: number,
  ): Promise<readonly (ChunkRef & { rank: number })[]>;
  /** Embedding leg input. Returns at most `limit` chunks with their sealed vectors, newest material first. */
  embeddedChunks(ownerId: string, limit: number): Promise<readonly EmbeddedChunkRef[]>;
  /** Removes every material of the owner and returns their blob keys so the caller can delete the objects. */
  eraseOwner(ownerId: string): Promise<readonly string[]>;
  /**
   * Which of `blobKeys` still belong to a material row, across every owner. Used only by the orphan sweep, which runs as
   * the system and so cannot use the owner-scoped reads. Returns keys only, never row content.
   */
  keysWithRows(blobKeys: readonly string[]): Promise<ReadonlySet<string>>;
}
