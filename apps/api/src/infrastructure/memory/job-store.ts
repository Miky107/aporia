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

/**
 * Process-local job store with the same semantics as the PostgreSQL adapter (infrastructure/db/job-store.ts): dedupe
 * while open, leases that expire, claims that reclaim them, and settlements fenced by the lease holder. The payload is
 * kept as JSON text so every read returns a fresh copy, as the database does.
 */
interface Row {
  id: string;
  kind: string;
  ownerId: string;
  payload: string;
  status: JobStatus;
  attempt: number;
  maxAttempts: number;
  progress: number | null;
  resultRef: string | null;
  lastError: string | null;
  runAt: Date;
  createdAt: Date;
  finishedAt: Date | null;
  dedupeKey: string | null;
  lockedBy: string | null;
  lockedUntil: Date | null;
  cancelRequestedAt: Date | null;
}

type Rows = Map<string, Row>;
type Wake = () => void;

function snapshot(row: Row): StoredJob {
  return {
    id: row.id,
    kind: row.kind,
    ownerId: row.ownerId,
    payload: JSON.parse(row.payload) as unknown,
    status: row.status,
    attempt: row.attempt,
    maxAttempts: row.maxAttempts,
    progress: row.progress,
    resultRef: row.resultRef,
    lastError: row.lastError,
    runAt: new Date(row.runAt),
    createdAt: new Date(row.createdAt),
    cancelRequested: row.cancelRequestedAt !== null,
  };
}

function isOpen(row: Row): boolean {
  return row.status === "queued" || row.status === "running";
}

function expired(row: Row, now: Date): boolean {
  return row.lockedUntil !== null && row.lockedUntil.getTime() < now.getTime();
}

function ownedBy(rows: Rows, ownerId: string, id: string): Row | undefined {
  const row = rows.get(id);
  return row !== undefined && row.ownerId === ownerId ? row : undefined;
}

/** The row only if this lease is still the one holding it (same owner, running, same worker). */
function heldBy(rows: Rows, lease: LeaseRef): Row | undefined {
  const row = ownedBy(rows, lease.ownerId, lease.id);
  return row !== undefined && row.status === "running" && row.lockedBy === lease.workerId
    ? row
    : undefined;
}

function openDuplicate(rows: Rows, job: NewJob): Row | undefined {
  if (job.dedupeKey === null) return undefined;
  return [...rows.values()].find(
    (row) =>
      row.ownerId === job.ownerId &&
      row.kind === job.kind &&
      row.dedupeKey === job.dedupeKey &&
      isOpen(row),
  );
}

/** Mirrors the prologue of interaction.claim_jobs: an expired lease ends terminally when cancelled or out of attempts. */
function settleExpired(rows: Rows, kinds: readonly string[], now: Date): void {
  for (const row of rows.values()) {
    if (row.status !== "running" || !kinds.includes(row.kind) || !expired(row, now)) continue;
    if (row.cancelRequestedAt === null && row.attempt < row.maxAttempts) continue;
    row.status = row.cancelRequestedAt === null ? "failed" : "cancelled";
    row.lastError ??= "lease expired";
    row.lockedBy = null;
    row.lockedUntil = null;
    row.finishedAt = now;
  }
}

function claimable(row: Row, request: ClaimRequest): boolean {
  if (!request.kinds.includes(row.kind)) return false;
  if (row.status === "queued") return row.runAt.getTime() <= request.now.getTime();
  return (
    row.status === "running" &&
    expired(row, request.now) &&
    row.attempt < row.maxAttempts &&
    row.cancelRequestedAt === null
  );
}

function lease(row: Row, request: ClaimRequest): void {
  row.status = "running";
  row.attempt += 1;
  row.lockedBy = request.workerId;
  row.lockedUntil = new Date(request.now.getTime() + request.leaseMs);
  row.finishedAt = null;
}

function claimRows(rows: Rows, request: ClaimRequest): StoredJob[] {
  settleExpired(rows, request.kinds, request.now);
  const picked = [...rows.values()]
    .filter((row) => claimable(row, request))
    .sort((a, b) => a.runAt.getTime() - b.runAt.getTime())
    .slice(0, Math.max(0, request.limit));
  return picked.map((row) => {
    lease(row, request);
    return snapshot(row);
  });
}

function requeueOrCancel(row: Row, cancelled: boolean, now: Date): void {
  row.status = cancelled ? "cancelled" : "queued";
  row.finishedAt = cancelled ? now : null;
}

/** Cancelled-meanwhile wins over retry and release, as in the database. */
function applySettlement(row: Row, outcome: Settlement, now: Date): void {
  row.lockedBy = null;
  row.lockedUntil = null;
  const cancelled = row.cancelRequestedAt !== null;
  switch (outcome.kind) {
    case "succeeded":
      row.status = "succeeded";
      row.resultRef = outcome.resultRef;
      row.finishedAt = now;
      return;
    case "failed":
      row.status = "failed";
      row.lastError = outcome.error;
      row.finishedAt = now;
      return;
    case "cancelled":
      row.status = "cancelled";
      row.finishedAt = now;
      return;
    case "retry":
      row.lastError = outcome.error;
      row.runAt = outcome.runAt;
      requeueOrCancel(row, cancelled, now);
      return;
    case "released":
      row.attempt -= 1;
      row.runAt = now;
      requeueOrCancel(row, cancelled, now);
      return;
  }
}

function insertRow(rows: Rows, wake: Wake, job: NewJob): Promise<InsertResult> {
  const open = openDuplicate(rows, job);
  if (open !== undefined) return Promise.resolve({ job: snapshot(open), created: false });
  if (rows.has(job.id)) return Promise.reject(new Error(`job ${job.id} already exists`));
  const row: Row = {
    id: job.id,
    kind: job.kind,
    ownerId: job.ownerId,
    payload: JSON.stringify(job.payload),
    status: "queued",
    attempt: 0,
    maxAttempts: job.maxAttempts,
    progress: null,
    resultRef: null,
    lastError: null,
    runAt: job.runAt,
    createdAt: job.createdAt,
    finishedAt: null,
    dedupeKey: job.dedupeKey,
    lockedBy: null,
    lockedUntil: null,
    cancelRequestedAt: null,
  };
  rows.set(row.id, row);
  wake();
  return Promise.resolve({ job: snapshot(row), created: true });
}

function cancelRow(rows: Rows, ownerId: string, id: string, now: Date): CancelOutcome {
  const row = ownedBy(rows, ownerId, id);
  if (row === undefined) return "missing";
  if (row.status === "queued") {
    row.status = "cancelled";
    row.finishedAt = now;
    return "cancelled";
  }
  if (row.status === "running") {
    row.cancelRequestedAt ??= now;
    return "cancel-requested";
  }
  return row.status === "cancelled" ? "cancelled" : "finished";
}

function heartbeatRow(
  rows: Rows,
  lease: LeaseRef,
  until: Date,
  progress: number | null,
): LeaseState {
  const row = heldBy(rows, lease);
  if (row === undefined) return "lost";
  row.lockedUntil = until;
  if (progress !== null) row.progress = progress;
  return row.cancelRequestedAt === null ? "held" : "cancel-requested";
}

function settleRow(rows: Rows, lease: LeaseRef, now: Date, outcome: Settlement): boolean {
  const row = heldBy(rows, lease);
  if (row === undefined) return false;
  applySettlement(row, outcome, now);
  return true;
}

export function createMemoryJobStore(): JobStore {
  const rows: Rows = new Map();
  const listeners = new Set<Wake>();
  const wake = (): void => {
    for (const listener of listeners) listener();
  };

  return {
    insert: (job) => insertRow(rows, wake, job),
    find: (ownerId, id) => {
      const row = ownedBy(rows, ownerId, id);
      return Promise.resolve(row === undefined ? null : snapshot(row));
    },
    cancel: (ownerId, id, now) => Promise.resolve(cancelRow(rows, ownerId, id, now)),
    claim: (request) => Promise.resolve(request.kinds.length === 0 ? [] : claimRows(rows, request)),
    heartbeat: (lease, now, leaseMs, progress) =>
      Promise.resolve(heartbeatRow(rows, lease, new Date(now.getTime() + leaseMs), progress)),
    settle: (lease, now, outcome) => Promise.resolve(settleRow(rows, lease, now, outcome)),
    subscribe: (onWake) => {
      listeners.add(onWake);
      return Promise.resolve(() => {
        listeners.delete(onWake);
        return Promise.resolve();
      });
    },
  };
}
