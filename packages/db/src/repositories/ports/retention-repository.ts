/** A ready export past its expiry, as the privileged sweep lists it. The caller deletes the blob and changes the status. */
export interface ExpiredExportRef {
  readonly exportId: string;
  readonly ownerId: string;
  readonly blobKey: string | null;
}

/**
 * Cross-owner retention reads and deletes for the scheduled retention job. Not owner-scoped: each method runs a
 * SECURITY DEFINER function from migration 0011 that bypasses RLS, so only the retention job may call this port.
 */
export interface RetentionRepository {
  /** Deletes ai.invocations rows created before `cutoff` that no graph node or edge cites. Resolves to the row count. */
  purgeAiInvocationsBefore(cutoff: Date): Promise<number>;
  /** Ready exports whose expires_at is at or before `now`, earliest first, at most `limit`. */
  listExpiredExports(now: Date, limit: number): Promise<readonly ExpiredExportRef[]>;
}
