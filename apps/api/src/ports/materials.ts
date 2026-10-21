/**
 * Learner study materials (ADR-042): uploaded files, imported URLs and git trees. Content is learner-owned, so every
 * read is scoped to one owner and embeddings never leave the process in clear (ADR-025 §4, ADR-044).
 */
export const MATERIAL_KINDS = ["pdf", "html", "markdown", "text", "code"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const MATERIAL_ORIGINS = ["upload", "url", "git"] as const;
export type MaterialOrigin = (typeof MATERIAL_ORIGINS)[number];

export const MATERIAL_STATUSES = ["queued", "processing", "ready", "failed"] as const;
export type MaterialStatus = (typeof MATERIAL_STATUSES)[number];

export interface MaterialOutlineNode {
  readonly title: string;
  readonly page?: number;
  readonly children: readonly MaterialOutlineNode[];
}

/** Public view of one material. Never includes the blob key, the content hash, or any embedding. */
export interface MaterialView {
  readonly id: string;
  readonly title: string;
  readonly kind: MaterialKind;
  readonly origin: MaterialOrigin;
  readonly originUrl: string | null;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly status: MaterialStatus;
  readonly failureCode: string | null;
  readonly chunkCount: number;
  readonly summary: string | null;
  readonly outline: readonly MaterialOutlineNode[];
  readonly createdAt: string;
}

/** One ranked passage returned by hybrid search (RRF over full-text and embedding legs). */
export interface MaterialHit {
  readonly materialId: string;
  readonly chunkId: string;
  readonly title: string;
  readonly sectionPath: readonly string[];
  readonly page: number | null;
  readonly content: string;
  readonly score: number;
}

/** Read-only access for other contexts (tutor, notebook). Owner-scoped: a foreign owner sees nothing. */
export interface MaterialsReader {
  get(ownerId: string, materialId: string): Promise<MaterialView | undefined>;
  list(ownerId: string, limit: number): Promise<readonly MaterialView[]>;
  search(ownerId: string, query: string, limit: number): Promise<readonly MaterialHit[]>;
}

export interface MaterialOutline {
  readonly summary: string | null;
  readonly outline: readonly MaterialOutlineNode[];
}

/** Produces the summary and outline for a parsed material. Failures are tolerated: the material stays ready without them. */
export interface MaterialOutliner {
  outline(
    input: {
      readonly title: string;
      readonly kind: MaterialKind;
      readonly headings: readonly string[];
      readonly excerpt: string;
    },
    signal?: AbortSignal,
  ): Promise<MaterialOutline>;
}

export interface MaterialUpload {
  readonly filename: string | undefined;
  readonly contentType: string | undefined;
  readonly body: AsyncIterable<Uint8Array>;
}

export interface MaterialAccepted {
  /** False when the owner already had identical content. The existing material is returned. */
  readonly created: boolean;
  readonly material: MaterialView;
}

/** Write-side application service consumed by the HTTP routes. Owner-scoped in every method. */
export interface MaterialsService {
  upload(ownerId: string, upload: MaterialUpload): Promise<MaterialAccepted>;
  importUrl(ownerId: string, url: string): Promise<MaterialAccepted>;
  importGit(
    ownerId: string,
    input: { readonly url: string; readonly ref?: string },
  ): Promise<MaterialAccepted>;
  list(ownerId: string, limit: number): Promise<readonly MaterialView[]>;
  get(ownerId: string, materialId: string): Promise<MaterialView | undefined>;
  remove(ownerId: string, materialId: string): Promise<boolean>;
  search(ownerId: string, query: string, limit: number): Promise<readonly MaterialHit[]>;
}
