const DAY_MS = 24 * 60 * 60 * 1000;

// Retention lifetimes applied by the scheduled purge job. Each value cites the ADR that sets it.

/** ai.invocations metadata rows are deleted this long after creation (ADR-025 section 3: traces 180 days, metrics only). */
export const AI_INVOCATION_METADATA_TTL_DAYS = 180;
export const AI_INVOCATION_METADATA_TTL_MS = AI_INVOCATION_METADATA_TTL_DAYS * DAY_MS;

/**
 * Prompt and completion content of AI calls lives 14 days (ADR-025 section 3, ADR-027 decision 2). ai.invocations
 * stores hashes and metrics only, so nothing is purged on this clock today. Recorded here so a content column, when
 * one exists, gets this lifetime.
 */
export const AI_TRACE_CONTENT_TTL_DAYS = 14;

/**
 * Export bundles expire APORIA_EXPORT_TTL_DAYS after they are ready (ADR-041 section 1): default 7, allowed 1 to 30.
 * The value is set per export at creation; the sweep honours the stored expires_at. This constant documents the default.
 */
export const EXPORT_DEFAULT_TTL_DAYS = 7;

// Operational limits, not ADR lifetimes.

/**
 * Rate-limit buckets idle this long are deleted. A bucket refills fully within one hour (the longest window in the
 * rate-limit specs), so an idle bucket behaves exactly like a fresh one and deleting it changes no decision.
 */
export const IDLE_RATE_LIMIT_BUCKET_MS = DAY_MS;

/** Rows read per sweep pass, and the most passes one run makes. A run therefore expires at most this many exports. */
export const EXPORT_SWEEP_BATCH = 100;
export const EXPORT_SWEEP_MAX_PASSES = 20;

/**
 * Owner of the system-scheduled purge job: the nil UUID, which no learner or account can hold. The job reads and
 * deletes cross-owner data only through the retention store, never through owner-scoped repositories.
 */
export const RETENTION_JOB_OWNER_ID = "00000000-0000-0000-0000-000000000000";
