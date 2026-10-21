import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, real, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";

// Not tied to a session; RLS uses owner_id = current user. The queue columns (payload through finished_at) were added
// by 0009_jobs_queue; the claim function that workers call across owners is defined in 0010_jobs_claim.
export const jobs = interaction.table(
  "jobs",
  {
    id: uuidPrimaryKey(),
    kind: text("kind").notNull(),
    ownerId: uuid("owner_id").notNull(),
    status: text("status").notNull(),
    progress: real("progress"),
    budget: jsonb("budget"),
    spent: jsonb("spent"),
    resultRef: text("result_ref"),
    createdAt: createdAtColumn(),
    payload: jsonb("payload")
      .notNull()
      .default(sql`'{}'::jsonb`),
    attempt: integer("attempt").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    runAt: timestampTz("run_at").notNull().defaultNow(),
    dedupeKey: text("dedupe_key"),
    lockedBy: text("locked_by"),
    lockedUntil: timestampTz("locked_until"),
    cancelRequestedAt: timestampTz("cancel_requested_at"),
    lastError: text("last_error"),
    startedAt: timestampTz("started_at"),
    finishedAt: timestampTz("finished_at"),
  },
  (table) => [
    check(
      "jobs_status_check",
      sql`${table.status} IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')`,
    ),
    check("jobs_attempt_check", sql`${table.attempt} >= 0 AND ${table.maxAttempts} >= 1`),
    // At most one open job per owner, kind and dedupe key (idempotent enqueue, see the job store).
    uniqueIndex("jobs_open_dedupe_idx")
      .on(table.ownerId, table.kind, table.dedupeKey)
      .where(sql`${table.dedupeKey} IS NOT NULL AND ${table.status} IN ('queued', 'running')`),
    index("jobs_queued_claim_idx")
      .on(table.kind, table.runAt)
      .where(sql`${table.status} = 'queued'`),
    index("jobs_running_lease_idx")
      .on(table.lockedUntil)
      .where(sql`${table.status} = 'running'`),
  ],
);
