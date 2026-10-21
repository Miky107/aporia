import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type MigrationMeta, readMigrationFiles } from "drizzle-orm/migrator";
import type { DbDriver, DriverKind, ScriptRun } from "../driver/types";
import { PGLITE_SHIMS } from "../pglite/pglite-shims";
import { DEFAULT_MIGRATIONS_FOLDER } from "./folder";

// Same bookkeeping table drizzle's migrator writes, so a database migrated here looks like one migrated by drizzle.
const TRACKING_DDL = [
  `CREATE SCHEMA IF NOT EXISTS "drizzle"`,
  `CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" ("id" SERIAL PRIMARY KEY, "hash" text NOT NULL, "created_at" bigint)`,
];
const LAST_APPLIED_SQL = `SELECT "created_at" FROM "drizzle"."__drizzle_migrations" ORDER BY "created_at" DESC LIMIT 1`;
const RECORD_SQL = `INSERT INTO "drizzle"."__drizzle_migrations" ("hash", "created_at") VALUES ($1, $2)`;

export interface StatementFailure {
  /** Index into the migration's breakpoint-split statements (drizzle splits on `--> statement-breakpoint`). */
  readonly statementIndex: number;
  /** The exact SQL chunk that failed (one chunk may hold several statements, e.g. a DO block plus a CREATE). */
  readonly statement: string;
  readonly code: string | undefined;
  readonly message: string;
}

export interface MigrationResult {
  readonly tag: string;
  readonly status: "applied" | "already-applied" | "failed" | "not-run";
  readonly chunks: number;
  readonly ms: number;
  readonly failure?: StatementFailure;
}

export interface MigrationRunOptions {
  readonly migrationsFolder?: string;
  /** Keep going after a failed migration, to list every failure in one run. Later migrations may then fail too. */
  readonly continueOnError?: boolean;
}

export interface MigrationReport {
  readonly results: readonly MigrationResult[];
  readonly ok: boolean;
  readonly totalMs: number;
}

interface JournalFile {
  readonly entries: readonly { readonly tag: string }[];
}

function readTags(folder: string): string[] {
  const journal = JSON.parse(
    readFileSync(join(folder, "meta", "_journal.json"), "utf8"),
  ) as JournalFile;
  return journal.entries.map((entry) => entry.tag);
}

// PGlite needs the shims (none today) before any DDL; postgres takes the bookkeeping DDL only.
function bootstrapStatements(kind: DriverKind): readonly string[] {
  return kind === "pglite" ? [...PGLITE_SHIMS, ...TRACKING_DDL] : TRACKING_DDL;
}

async function prepare(driver: DbDriver): Promise<void> {
  await driver.transactionScript(async (run) => {
    for (const statement of bootstrapStatements(driver.kind)) await run.exec(statement);
  });
}

async function lastAppliedMillis(driver: DbDriver): Promise<number> {
  const rows = await driver.execute(LAST_APPLIED_SQL);
  const row = rows[0];
  return row === undefined ? -1 : Number(row.created_at);
}

function failureOf(statementIndex: number, statement: string, error: unknown): StatementFailure {
  const code = (error as { code?: unknown }).code;
  return {
    statementIndex,
    statement: statement.trim(),
    code: typeof code === "string" ? code : undefined,
    message: error instanceof Error ? error.message : String(error),
  };
}

function elapsedSince(started: number): number {
  return Math.round(performance.now() - started);
}

async function runMigrationBody(
  run: ScriptRun,
  meta: MigrationMeta,
  cursor: { index: number },
): Promise<void> {
  for (const [index, statement] of meta.sql.entries()) {
    cursor.index = index;
    if (statement.trim() !== "") await run.exec(statement);
  }
  await run.rows(RECORD_SQL, [meta.hash, meta.folderMillis]);
}

// One migration, one transaction (as the PGlite runner did). On failure the transaction rolls back.
async function applyOne(
  driver: DbDriver,
  tag: string,
  meta: MigrationMeta,
): Promise<MigrationResult> {
  const started = performance.now();
  const cursor = { index: 0 };
  const chunks = meta.sql.length;
  try {
    await driver.transactionScript((run) => runMigrationBody(run, meta, cursor));
    return { tag, status: "applied", chunks, ms: elapsedSince(started) };
  } catch (error) {
    const statement = meta.sql[cursor.index] ?? "";
    return {
      tag,
      status: "failed",
      chunks,
      ms: elapsedSince(started),
      failure: failureOf(cursor.index, statement, error),
    };
  }
}

function notRun(tag: string, meta: MigrationMeta): MigrationResult {
  return { tag, status: "not-run", chunks: meta.sql.length, ms: 0 };
}

async function runEntry(
  driver: DbDriver,
  tag: string,
  meta: MigrationMeta,
  lastApplied: number,
): Promise<MigrationResult> {
  if (lastApplied >= meta.folderMillis) {
    return { tag, status: "already-applied", chunks: meta.sql.length, ms: 0 };
  }
  return applyOne(driver, tag, meta);
}

interface RunPlan {
  readonly tags: readonly string[];
  readonly metas: readonly MigrationMeta[];
  readonly lastApplied: number;
  readonly continueOnError: boolean;
}

async function runAll(driver: DbDriver, plan: RunPlan): Promise<MigrationResult[]> {
  const results: MigrationResult[] = [];
  let halted = false;
  for (const [index, meta] of plan.metas.entries()) {
    const tag = plan.tags[index] ?? `index-${String(index)}`;
    if (halted) {
      results.push(notRun(tag, meta));
      continue;
    }
    const result = await runEntry(driver, tag, meta, plan.lastApplied);
    results.push(result);
    halted = result.status === "failed" && !plan.continueOnError;
  }
  return results;
}

/**
 * Applies packages/db/migrations in journal order through any DbDriver. Bookkeeping matches drizzle's migrator, so
 * already-applied migrations are skipped on both drivers. Stops at the first failure unless `continueOnError` is set.
 */
export async function applyMigrations(
  driver: DbDriver,
  options: MigrationRunOptions = {},
): Promise<MigrationReport> {
  const started = performance.now();
  const folder = options.migrationsFolder ?? DEFAULT_MIGRATIONS_FOLDER;
  await prepare(driver);
  const tags = readTags(folder);
  const metas = readMigrationFiles({ migrationsFolder: folder });
  const lastApplied = await lastAppliedMillis(driver);
  const results = await runAll(driver, {
    tags,
    metas,
    lastApplied,
    continueOnError: options.continueOnError === true,
  });
  return {
    results,
    ok: results.every((r) => r.status === "applied" || r.status === "already-applied"),
    totalMs: elapsedSince(started),
  };
}

/** First failed migration in a report, or undefined when the run succeeded. */
export function firstFailure(report: MigrationReport): MigrationResult | undefined {
  return report.results.find((result) => result.status === "failed");
}
