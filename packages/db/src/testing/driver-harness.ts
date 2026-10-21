// Shared setup for the driver parity suites. PGlite runs in memory with one superuser connection, so `admin` and `app`
// are the same driver there. Postgres uses the global-setup container: `admin` is the superuser and `app` the
// RLS-subject login role, as in production.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, inject } from "vitest";
import { createPgliteDriver } from "../driver/pglite-driver";
import { createPostgresDriver } from "../driver/postgres-driver";
import type { DbDriver, DriverKind, Row } from "../driver/types";
import { applyMigrations, type MigrationReport } from "../migrations/runner";
import type { TestDatabaseUrls } from "./database-urls";
import { SKIP_REASON } from "./docker";

export const EXPECTED_MIGRATIONS = 20;
export const EMBEDDING_DIMENSIONS = 1024;

export interface Harness {
  readonly kind: DriverKind;
  /** Superuser: seeds data and bypasses RLS. */
  readonly admin: DbDriver;
  /** Login role that inherits aporia_app: row-level security applies. */
  readonly app: DbDriver;
  close(): Promise<void>;
}

export interface OpenedHarness {
  readonly harness: Harness;
  readonly report: MigrationReport;
}

export type Access = () => OpenedHarness;
export type RegisterGroup = (access: Access) => void;
type SuiteFn = (name: string, body: () => void) => void;

export interface DriverTarget {
  readonly kind: DriverKind;
  readonly suite: SuiteFn;
  readonly open: () => Promise<OpenedHarness>;
}

export interface ScopeIds {
  readonly userId?: string;
  readonly learnerId?: string;
}

export interface Trail {
  readonly userId: string;
  readonly learnerId: string;
  readonly threadId: string;
  readonly sessionId: string;
}

const EVENT_SQL = `INSERT INTO interaction.events (id, session_id, learner_id, type, payload) VALUES ($1, $2, $3, 'turn', '{}'::jsonb)`;

export async function openPgliteHarness(): Promise<OpenedHarness> {
  const driver = await createPgliteDriver();
  const harness: Harness = {
    kind: "pglite",
    admin: driver,
    app: driver,
    close: () => driver.close(),
  };
  return { harness, report: await applyMigrations(driver) };
}

export async function openPostgresHarness(urls: TestDatabaseUrls): Promise<OpenedHarness> {
  const admin = createPostgresDriver({ url: urls.adminUrl, maxConnections: 2 });
  const app = createPostgresDriver({ url: urls.appUrl, maxConnections: 4 });
  const harness: Harness = {
    kind: "postgres",
    admin,
    app,
    close: async () => {
      await Promise.all([admin.close(), app.close()]);
    },
  };
  return { harness, report: await applyMigrations(admin) };
}

export const pgliteTarget: DriverTarget = {
  kind: "pglite",
  suite: describe,
  open: openPgliteHarness,
};

// Skips the whole postgres half when Docker was unavailable in global setup, as describeWithDatabase does.
export function postgresTarget(): DriverTarget {
  const urls = inject("testDatabase");
  if (urls === null) {
    return {
      kind: "postgres",
      suite: describe.skip,
      open: () => Promise.reject(new Error(SKIP_REASON)),
    };
  }
  return { kind: "postgres", suite: describe, open: () => openPostgresHarness(urls) };
}

/** Registers each group once per driver. Groups call describe/it themselves and reach the harness through `access`. */
export function describeDriver(target: DriverTarget, groups: readonly RegisterGroup[]): void {
  target.suite(`driver parity [${target.kind}]`, () => {
    let opened: OpenedHarness | undefined;
    beforeAll(async () => {
      opened = await target.open();
    }, 180_000);
    afterAll(async () => {
      await opened?.harness.close();
    });
    const access: Access = () => {
      if (opened === undefined) throw new Error("driver harness is not open");
      return opened;
    };
    for (const register of groups) register(access);
  });
}

/** Runs one parameterised statement in its own transaction and returns its rows. */
export function runRows<T extends Row = Row>(
  driver: DbDriver,
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  return driver.transactionScript(async (run) => (await run.rows(text, params)) as T[]);
}

/** Runs raw SQL as aporia_app with scope settings: the transaction-local switch that withUserScope makes. */
export function runAsAppRole<T extends Row = Row>(
  driver: DbDriver,
  text: string,
  params: readonly unknown[] = [],
  scope: ScopeIds = {},
): Promise<T[]> {
  return driver.transactionScript(async (run) => {
    await run.exec("SET LOCAL ROLE aporia_app");
    await run.rows(
      "SELECT set_config('app.user_id', $1, true), set_config('app.learner_id', $2, true)",
      [scope.userId ?? "", scope.learnerId ?? ""],
    );
    return (await run.rows(text, params)) as T[];
  });
}

export async function insertId(
  driver: DbDriver,
  text: string,
  params: readonly unknown[],
): Promise<string> {
  const id = (await runRows<{ id: string }>(driver, text, params))[0]?.id;
  if (id === undefined) throw new Error(`INSERT returned no row: ${text.slice(0, 60)}`);
  return id;
}

/** Seeds a learner with a thread, a session, one moment and two events, as the superuser. */
export async function seedTrail(admin: DbDriver): Promise<Trail> {
  const userId = randomUUID();
  const learnerId = await insertId(
    admin,
    `INSERT INTO learner.learners (user_id) VALUES ($1) RETURNING id`,
    [userId],
  );
  const threadId = await insertId(
    admin,
    `INSERT INTO interaction.threads (learner_id, title, mode) VALUES ($1, 'parity', 'learn') RETURNING id`,
    [learnerId],
  );
  const sessionId = await insertId(
    admin,
    `INSERT INTO interaction.sessions (thread_id, learner_id, mode) VALUES ($1, $2, 'learn') RETURNING id`,
    [threadId, learnerId],
  );
  // moments.turn_event_id references events.id, so the turn event is inserted first.
  const turnEventId = `evt-${randomUUID()}`;
  await runRows(admin, EVENT_SQL, [turnEventId, sessionId, learnerId]);
  await runRows(
    admin,
    `INSERT INTO interaction.moments (thread_id, session_id, turn_event_id, fig_number, title, spec)
     VALUES ($1, $2, $3, 1, 'fig', '{}'::jsonb)`,
    [threadId, sessionId, turnEventId],
  );
  await runRows(
    admin,
    `UPDATE interaction.threads SET last_moment_id = (SELECT id FROM interaction.moments WHERE thread_id = $1)
      WHERE id = $1`,
    [threadId],
  );
  await runRows(admin, EVENT_SQL, [`evt-${randomUUID()}`, sessionId, learnerId]);
  return { userId, learnerId, threadId, sessionId };
}

/** Dense text form of a sparse vector with EMBEDDING_DIMENSIONS components. */
export function sparseVector(components: Readonly<Record<number, number>>): string {
  const values = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) => components[index] ?? 0);
  return `[${values.join(",")}]`;
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export async function waitFor(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate() && Date.now() < deadline) await sleep(10);
}

/** The error and its causes as text. drizzle wraps driver errors, so the database message sits in `cause`. */
export function messageChain(error: unknown): string {
  const parts: string[] = [];
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    parts.push(`${current.name}: ${current.message}`);
  }
  return parts.join("\n");
}

export async function rejectionText(work: PromiseLike<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    return messageChain(error);
  }
  throw new Error("expected the operation to reject, but it resolved");
}
