import type { JsonRecord } from "../domain/json.js";

export type ErasureScope = { readonly scope: "account" } | { readonly scope: "thread"; readonly threadId: string };

export interface ConsentView {
  readonly id: string;
  readonly kind: string;
  readonly scope: JsonRecord;
  readonly grantedAt: string;
  readonly revokedAt: string | null;
}

export interface AccountService {
  /** TODO(data): start the aporia-export/v1 job and emit job.completed. */
  requestExport(): Promise<void>;
  /** TODO(data): schedule erasure within 30 days (ADR-025 §2). */
  requestErasure(erasure: ErasureScope): Promise<void>;
  /** TODO(data): read consents from storage. Phase 0 has none. */
  listConsents(): Promise<readonly ConsentView[]>;
}

export function createAccountService(): AccountService {
  return {
    requestExport: () => Promise.resolve(),
    requestErasure: () => Promise.resolve(),
    listConsents: () => Promise.resolve([]),
  };
}
