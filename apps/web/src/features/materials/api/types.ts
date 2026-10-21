// Local mirror of apps/api/src/ports/materials.ts (ADR-042). apps/web does not depend on the api package, and no generated
// materials schema exists in packages/core yet. Once contracts/openapi.yaml defines the materials paths and the generated
// types land, replace these declarations with aliases of the generated components.

export type MaterialKind = "pdf" | "html" | "markdown" | "text" | "code";

export type MaterialOrigin = "upload" | "url" | "git";

export type MaterialStatus = "queued" | "processing" | "ready" | "failed";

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

/** One ranked passage returned by search. */
export interface MaterialHit {
  readonly materialId: string;
  readonly chunkId: string;
  readonly title: string;
  readonly sectionPath: readonly string[];
  readonly page: number | null;
  readonly content: string;
  readonly score: number;
}

/**
 * The result of an import. `created` is true for a new material (202). It is false when the owner already had
 * identical content (200), and `material` is then the existing one.
 */
export interface MaterialAccepted {
  readonly created: boolean;
  readonly material: MaterialView;
}

export interface MaterialGitInput {
  readonly url: string;
  readonly ref?: string;
}
