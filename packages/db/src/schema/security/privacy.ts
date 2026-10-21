import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { security } from "../_shared/pg-schemas";

// Closed vocabularies for the privacy tables. Enforced by CHECK constraints so SQL cannot drift from the contract.
export const CONSENT_PURPOSES = [
  "trace_content",
  "training_eval_use",
  "product_email",
  "voice_audio_retention",
] as const;
export const EXPORT_STATUSES = ["queued", "running", "ready", "failed", "expired"] as const;
export const OPEN_EXPORT_STATUSES = ["queued", "running"] as const;
export const ERASURE_SCOPES = ["account", "thread"] as const;
export const ERASURE_STATUSES = ["pending", "completed", "cancelled"] as const;

const inList = (column: string, values: readonly string[]): ReturnType<typeof sql.raw> =>
  sql.raw(`${column} in (${values.map((v) => `'${v}'`).join(", ")})`);

// Append-only history of consent grants and revocations (ADR-025). Current state is the latest row per purpose.
export const consentEvents = security.table(
  "consent_events",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id").notNull(),
    purpose: text("purpose").notNull(),
    granted: boolean("granted").notNull(),
    policyVersion: integer("policy_version").notNull(),
    recordedAt: timestampTz("recorded_at").notNull().defaultNow(),
  },
  (t) => [
    index("consent_events_user_purpose_idx").on(t.userId, t.purpose, t.recordedAt),
    check("consent_events_purpose_check", inList(t.purpose.name, CONSENT_PURPOSES)),
    check("consent_events_version_check", sql`${t.policyVersion} >= 1`),
  ],
);

// Export bundle jobs. At most one open (queued or running) job per user, enforced by a partial unique index.
export const dataExports = security.table(
  "data_exports",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id").notNull(),
    status: text("status").notNull(),
    jobId: uuid("job_id"),
    progress: doublePrecision("progress"),
    format: text("format").notNull().default("aporia-export/v1"),
    requestedAt: timestampTz("requested_at").notNull().defaultNow(),
    completedAt: timestampTz("completed_at"),
    expiresAt: timestampTz("expires_at"),
    blobKey: text("blob_key"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    sha256: text("sha256"),
    tokenHash: text("token_hash"),
    tokenExpiresAt: timestampTz("token_expires_at"),
    tokenUsedAt: timestampTz("token_used_at"),
  },
  (t) => [
    uniqueIndex("data_exports_one_open_per_user_idx")
      .on(t.userId)
      .where(sql`${t.status} in ('queued', 'running')`),
    index("data_exports_user_requested_idx").on(t.userId, t.requestedAt),
    index("data_exports_expiry_idx")
      .on(t.expiresAt)
      .where(sql`${t.status} = 'ready'`),
    check("data_exports_status_check", inList(t.status.name, EXPORT_STATUSES)),
  ],
);

// Erasure tombstones. The audit row keeps only a hash of the scope and per-table counts; userId and targetId are
// nulled when the erasure completes, so the audit trail holds no personal data (ADR-025).
export const erasures = security.table(
  "erasures",
  {
    id: uuidPrimaryKey(),
    userId: uuid("user_id"),
    targetId: uuid("target_id"),
    scope: text("scope").notNull(),
    scopeHash: text("scope_hash").notNull(),
    status: text("status").notNull(),
    requestedAt: timestampTz("requested_at").notNull().defaultNow(),
    graceUntil: timestampTz("grace_until").notNull(),
    completedAt: timestampTz("completed_at"),
    report: jsonb("report").$type<Record<string, number>>(),
    createdAt: createdAtColumn(),
  },
  (t) => [
    uniqueIndex("erasures_one_pending_account_idx")
      .on(t.userId)
      .where(sql`${t.status} = 'pending' and ${t.scope} = 'account'`),
    index("erasures_due_idx")
      .on(t.graceUntil)
      .where(sql`${t.status} = 'pending'`),
    check("erasures_scope_check", inList(t.scope.name, ERASURE_SCOPES)),
    check("erasures_status_check", inList(t.status.name, ERASURE_STATUSES)),
  ],
);

// Token-bucket state for the Postgres RateLimitStore adapter. Keys are opaque strings built by the caller; rows are
// pruned by the retention job once their updated_at_ms is old enough to have fully refilled.
export const rateLimitBuckets = security.table(
  "rate_limit_buckets",
  {
    key: text("key").primaryKey(),
    tokens: doublePrecision("tokens").notNull(),
    updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
  },
  (t) => [index("rate_limit_buckets_updated_idx").on(t.updatedAtMs)],
);
