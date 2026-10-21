import { sql, type SQL } from "drizzle-orm";
import type { AporiaClient, AporiaDb } from "@aporia/db";
import type { JobStatus } from "../../ports/jobs.js";
import type {
  CancelOutcome,
  ClaimRequest,
  InsertResult,
  JobStore,
  LeaseRef,
  LeaseState,
  NewJob,
  Settlement,
  StoredJob,
} from "../../ports/job-store.js";

// Adapter over interaction.jobs. Owner-facing statements run in a transaction that sets app.user_id, so row-level
// security confines them to the owner. claim goes through the SECURITY DEFINER function interaction.claim_jobs
// (migration 0010) because a worker leases jobs across owners. Every settlement is fenced by locked_by.

/** Channel used by inserts (pg_notify, same transaction) and consumed by subscribe (LISTEN). */
export const JOBS_CHANNEL = "aporia_jobs";

type JobTx = Parameters<Parameters<AporiaDb["transaction"]>[0]>[0];

// db.execute returns timestamptz as PostgreSQL text ("2026-10-20 12:01:00.5+00"); toDate accepts both forms.
type Stamp = Date | string;
type JobRow = {
  id: string;
  kind: string;
  ownerId: string;
  payload: unknown;
  status: string;
  attempt: number;
  maxAttempts: number;
  progress: number | null;
  resultRef: string | null;
  lastError: string | null;
  runAt: Stamp;
  createdAt: Stamp;
  cancelRequestedAt: Stamp | null;
};

const jobColumns = sql`id, kind, owner_id AS "ownerId", payload, status, attempt, max_attempts AS "maxAttempts", progress, result_ref AS "resultRef", last_error AS "lastError", run_at AS "runAt", created_at AS "createdAt", cancel_requested_at AS "cancelRequestedAt"`;

function toDate(value: Stamp): Date {
  if (value instanceof Date) return value;
  return new Date(value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
}

function toStored(row: JobRow): StoredJob {
  return {
    id: row.id,
    kind: row.kind,
    ownerId: row.ownerId,
    payload: row.payload,
    status: row.status as JobStatus,
    attempt: row.attempt,
    maxAttempts: row.maxAttempts,
    progress: row.progress,
    resultRef: row.resultRef,
    lastError: row.lastError,
    runAt: toDate(row.runAt),
    createdAt: toDate(row.createdAt),
    cancelRequested: row.cancelRequestedAt !== null,
  };
}

/** Runs `work` in one transaction with app.user_id set (transaction-local, so pooled connections never keep it). */
function scoped<T>(db: AporiaDb, ownerId: string, work: (tx: JobTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.user_id', ${ownerId}, true)`);
    return work(tx);
  });
}

async function insertOnce(tx: JobTx, job: NewJob): Promise<StoredJob | undefined> {
  const rows = await tx.execute<JobRow>(sql`
    INSERT INTO interaction.jobs (id, kind, owner_id, status, payload, run_at, max_attempts, dedupe_key, created_at)
    VALUES (${job.id}::uuid, ${job.kind}, ${job.ownerId}::uuid, 'queued', ${JSON.stringify(job.payload)}::jsonb,
            ${job.runAt.toISOString()}::timestamptz, ${job.maxAttempts}::integer, ${job.dedupeKey},
            ${job.createdAt.toISOString()}::timestamptz)
    ON CONFLICT (owner_id, kind, dedupe_key)
      WHERE dedupe_key IS NOT NULL AND status IN ('queued', 'running')
      DO NOTHING
    RETURNING ${jobColumns}`);
  const row = rows[0];
  return row === undefined ? undefined : toStored(row);
}

async function findOpenDuplicate(tx: JobTx, job: NewJob): Promise<StoredJob | undefined> {
  const rows = await tx.execute<JobRow>(sql`
    SELECT ${jobColumns} FROM interaction.jobs
     WHERE owner_id = ${job.ownerId}::uuid AND kind = ${job.kind} AND dedupe_key = ${job.dedupeKey}
       AND status IN ('queued', 'running')`);
  const row = rows[0];
  return row === undefined ? undefined : toStored(row);
}

/** Settlement SET clause. Every branch clears the lease; `released` gives the attempt back and honours a cancel request. */
function settlementSet(outcome: Settlement, now: Date): SQL {
  const at = sql`${now.toISOString()}::timestamptz`;
  switch (outcome.kind) {
    case "succeeded":
      return sql`status = 'succeeded', result_ref = ${outcome.resultRef}, finished_at = ${at}, locked_by = NULL, locked_until = NULL`;
    case "failed":
      return sql`status = 'failed', last_error = ${outcome.error}, finished_at = ${at}, locked_by = NULL, locked_until = NULL`;
    case "cancelled":
      return sql`status = 'cancelled', finished_at = ${at}, locked_by = NULL, locked_until = NULL`;
    case "retry":
      return sql`status = CASE WHEN cancel_requested_at IS NULL THEN 'queued' ELSE 'cancelled' END, run_at = ${outcome.runAt.toISOString()}::timestamptz, last_error = ${outcome.error}, finished_at = CASE WHEN cancel_requested_at IS NULL THEN NULL ELSE ${at} END, locked_by = NULL, locked_until = NULL`;
    case "released":
      return sql`status = CASE WHEN cancel_requested_at IS NULL THEN 'queued' ELSE 'cancelled' END, attempt = attempt - 1, run_at = ${at}, finished_at = CASE WHEN cancel_requested_at IS NULL THEN NULL ELSE ${at} END, locked_by = NULL, locked_until = NULL`;
  }
}

async function insertJob(db: AporiaDb, job: NewJob): Promise<InsertResult> {
  return scoped(db, job.ownerId, async (tx) => {
    // Two rounds cover the race where the conflicting job finishes between the insert and the lookup.
    for (let round = 0; round < 2; round++) {
      const inserted = await insertOnce(tx, job);
      if (inserted !== undefined) {
        await tx.execute(sql`SELECT pg_notify(${JOBS_CHANNEL}, ${job.kind})`);
        return { job: inserted, created: true };
      }
      const open = await findOpenDuplicate(tx, job);
      if (open !== undefined) return { job: open, created: false };
    }
    throw new Error("job insert conflicted with an open job that could not be read back");
  });
}

async function findJob(db: AporiaDb, ownerId: string, id: string): Promise<StoredJob | null> {
  return scoped(db, ownerId, async (tx) => {
    const rows = await tx.execute<JobRow>(sql`
      SELECT ${jobColumns} FROM interaction.jobs WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid`);
    const row = rows[0];
    return row === undefined ? null : toStored(row);
  });
}

/** A queued job ends at once; a running one gets a cancel request that its heartbeat reveals. */
async function cancelJob(
  db: AporiaDb,
  ownerId: string,
  id: string,
  now: Date,
): Promise<CancelOutcome> {
  const where = sql`id = ${id}::uuid AND owner_id = ${ownerId}::uuid`;
  return scoped(db, ownerId, async (tx) => {
    const queued = await tx.execute<{ id: string }>(sql`
      UPDATE interaction.jobs SET status = 'cancelled', finished_at = ${now.toISOString()}::timestamptz
       WHERE ${where} AND status = 'queued' RETURNING id`);
    if (queued.length > 0) return "cancelled";
    const running = await tx.execute<{ id: string }>(sql`
      UPDATE interaction.jobs SET cancel_requested_at = COALESCE(cancel_requested_at, ${now.toISOString()}::timestamptz)
       WHERE ${where} AND status = 'running' RETURNING id`);
    if (running.length > 0) return "cancel-requested";
    const current = await tx.execute<{ status: string }>(
      sql`SELECT status FROM interaction.jobs WHERE ${where}`,
    );
    const row = current[0];
    if (row === undefined) return "missing";
    return row.status === "cancelled" ? "cancelled" : "finished";
  });
}

async function claimJobs(db: AporiaDb, request: ClaimRequest): Promise<readonly StoredJob[]> {
  if (request.kinds.length === 0 || request.limit <= 0) return [];
  const kinds = sql.join(
    request.kinds.map((kind) => sql`${kind}`),
    sql`, `,
  );
  const rows = await db.execute<JobRow>(sql`
    SELECT ${jobColumns}
      FROM interaction.claim_jobs(
        ARRAY[${kinds}]::text[], ${request.workerId}, ${request.now.toISOString()}::timestamptz,
        ${request.leaseMs}::integer, ${request.limit}::integer)`);
  return rows.map(toStored);
}

/** `until` is the new lease expiry; the caller computes it from its clock. */
async function heartbeatJob(
  db: AporiaDb,
  lease: LeaseRef,
  until: Date,
  progress: number | null,
): Promise<LeaseState> {
  return scoped(db, lease.ownerId, async (tx) => {
    const rows = await tx.execute<{ cancelRequestedAt: Stamp | null }>(sql`
      UPDATE interaction.jobs
         SET locked_until = ${until.toISOString()}::timestamptz, progress = COALESCE(${progress}::real, progress)
       WHERE id = ${lease.id}::uuid AND owner_id = ${lease.ownerId}::uuid
         AND status = 'running' AND locked_by = ${lease.workerId}
      RETURNING cancel_requested_at AS "cancelRequestedAt"`);
    const row = rows[0];
    if (row === undefined) return "lost";
    return row.cancelRequestedAt === null ? "held" : "cancel-requested";
  });
}

async function settleJob(
  db: AporiaDb,
  lease: LeaseRef,
  now: Date,
  outcome: Settlement,
): Promise<boolean> {
  return scoped(db, lease.ownerId, async (tx) => {
    const rows = await tx.execute<{ id: string }>(sql`
      UPDATE interaction.jobs SET ${settlementSet(outcome, now)}
       WHERE id = ${lease.id}::uuid AND owner_id = ${lease.ownerId}::uuid
         AND status = 'running' AND locked_by = ${lease.workerId}
      RETURNING id`);
    return rows.length > 0;
  });
}

export function createDbJobStore(client: Pick<AporiaClient, "db" | "sql">): JobStore {
  const { db, sql: connection } = client;
  return {
    insert: (job) => insertJob(db, job),
    find: (ownerId, id) => findJob(db, ownerId, id),
    cancel: (ownerId, id, now) => cancelJob(db, ownerId, id, now),
    claim: (request) => claimJobs(db, request),
    heartbeat: (lease, now, leaseMs, progress) =>
      heartbeatJob(db, lease, new Date(now.getTime() + leaseMs), progress),
    settle: (lease, now, outcome) => settleJob(db, lease, now, outcome),
    subscribe: async (onWake) => {
      const listener = await connection.listen(JOBS_CHANNEL, () => {
        onWake();
      });
      return async () => {
        await listener.unlisten();
      };
    },
  };
}
