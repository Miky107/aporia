// Immutable curriculum versions per thread (ADR-036, SPEC-07). Versions are never updated; a recompile of the
// same input returns the version already stored.
export interface ThreadCurriculumVersion {
  readonly id: string;
  readonly threadId: string;
  readonly version: number;
  readonly inputHash: string;
  readonly jobId: string | null;
  readonly draft: unknown;
  readonly compiled: unknown;
  readonly createdAt: Date;
}

export type CurriculumVersionSummary = Omit<ThreadCurriculumVersion, "draft" | "compiled">;

export interface NewCurriculumVersion {
  readonly threadId: string;
  readonly inputHash: string;
  readonly jobId: string | null;
  readonly draft: unknown;
  readonly compiled: unknown;
}

export interface CurriculumRepository {
  // Stores the next version for the thread, or returns the existing one with the same input hash (created = false).
  insertVersion(
    learnerId: string,
    input: NewCurriculumVersion,
  ): Promise<{ version: ThreadCurriculumVersion; created: boolean }>;
  latest(learnerId: string, threadId: string): Promise<ThreadCurriculumVersion | null>;
  getVersion(
    learnerId: string,
    threadId: string,
    version: number,
  ): Promise<ThreadCurriculumVersion | null>;
  listVersions(learnerId: string, threadId: string): Promise<CurriculumVersionSummary[]>;
}
