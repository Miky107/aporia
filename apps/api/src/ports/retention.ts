/** A ready export past its expiry, as the privileged sweep lists it. Resolve it through the owner-scoped export repository before acting. */
export interface ExpiredExportRef {
  readonly exportId: string;
  readonly ownerId: string;
  readonly blobKey: string | null;
}

/**
 * Cross-owner retention work for the scheduled purge job. Only the database adapter implements it, through the
 * SECURITY DEFINER functions of migration 0011; no request path may call it.
 */
export interface RetentionStore {
  /** Deletes AI invocation metadata created before `cutoff` that no graph node or edge cites. Resolves to the count. */
  purgeAiInvocationsBefore(cutoff: Date): Promise<number>;
  /** Ready exports whose expiry is at or before `now`, earliest first, at most `limit`. */
  listExpiredExports(now: Date, limit: number): Promise<readonly ExpiredExportRef[]>;
  /** Deletes rate-limit buckets not updated since `cutoffMs`. Resolves to the count. */
  pruneRateLimitBuckets(cutoffMs: number): Promise<number>;
}
