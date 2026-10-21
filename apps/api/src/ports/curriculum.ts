import type { CompiledCurriculum, CoverageMarkSummary, OutlineSection } from "@aporia/graph";

/** Background compile of one thread's curriculum (ADR-036 decision 7). Idempotent per thread while a job is open. */
export const CURRICULUM_COMPILE_JOB_KIND = "curriculum.compile";

/** Optional scope of one compile: a goal other than the thread's, and the materials to read in this order. */
export interface CurriculumCompileOptions {
  readonly goal?: string | undefined;
  readonly materialIds?: readonly string[] | undefined;
}

/** The owner comes from the job; the payload names the thread and the optional scope. */
export interface CurriculumCompilePayload extends CurriculumCompileOptions {
  readonly threadId: string;
}

/** What the compiler reads for one owned thread. `document` is untrusted material: it reaches the model only inside <document>. */
export interface CurriculumSourceInput {
  readonly goal: string;
  readonly lang: string;
  readonly outline: readonly OutlineSection[];
  readonly document: string;
  readonly existingKeys: readonly string[];
  /** Material ids with the version the compiler read; they feed the input hash, so changed material means a new version. */
  readonly materials: readonly { readonly id: string; readonly version: string }[];
}

/** Loads the compiler inputs of an owned thread. Materials storage arrives with ingestion (Wave 2 A); until then callers inject a source. */
export interface CurriculumSource {
  load(
    ownerId: string,
    threadId: string,
    options?: CurriculumCompileOptions,
  ): Promise<CurriculumSourceInput>;
}

/** The model call behind the curriculum.compile prompt. The result is untrusted until the handler parses and compiles it. */
export interface CurriculumDrafter {
  draft(input: CurriculumSourceInput, signal?: AbortSignal): Promise<unknown>;
}

/** One stored version. `compiled` is the JSON written by the compiler; readers parse it against the contract schema. */
export interface StoredCurriculumVersion {
  readonly id: string;
  readonly threadId: string;
  readonly version: number;
  readonly inputHash: string;
  readonly createdAt: Date;
  readonly compiled: unknown;
}

export interface NewStoredCurriculum {
  readonly threadId: string;
  readonly inputHash: string;
  readonly jobId: string | null;
  readonly draft: unknown;
  readonly compiled: CompiledCurriculum;
}

/** Immutable versions per thread. Every call is scoped to one owner. */
export interface CurriculumStore {
  /** Stores the next version, or returns the stored one with the same input hash (created = false). */
  insertVersion(
    ownerId: string,
    input: NewStoredCurriculum,
  ): Promise<{ version: StoredCurriculumVersion; created: boolean }>;
  latest(ownerId: string, threadId: string): Promise<StoredCurriculumVersion | null>;
  getVersion(
    ownerId: string,
    threadId: string,
    version: number,
  ): Promise<StoredCurriculumVersion | null>;
}

/** Coverage marks of one thread, summarised per concept and mark by the ledger. The reduction to rows happens in the service. */
export interface CoverageReader {
  listForThread(ownerId: string, threadId: string): Promise<readonly CoverageMarkSummary[]>;
}
