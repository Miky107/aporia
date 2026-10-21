import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readDatabaseUrl } from "./config";
import { createPostgresDriver } from "./driver/postgres-driver";
import { DEFAULT_MIGRATIONS_FOLDER } from "./migrations/folder";
import { applyMigrations, firstFailure, type MigrationReport } from "./migrations/runner";

export { DEFAULT_MIGRATIONS_FOLDER };

// Applies pending migrations using a single connection. Each migration runs in its own transaction.
export async function runMigrations(
  url: string,
  migrationsFolder: string = DEFAULT_MIGRATIONS_FOLDER,
): Promise<void> {
  const driver = createPostgresDriver({ url, maxConnections: 1 });
  try {
    assertMigrated(await applyMigrations(driver, { migrationsFolder }));
  } finally {
    await driver.close();
  }
}

function assertMigrated(report: MigrationReport): void {
  const failed = firstFailure(report);
  if (failed === undefined) return;
  const detail = failed.failure?.message ?? "unknown error";
  throw new Error(`migration ${failed.tag} failed: ${detail}`);
}

function isEntrypoint(): boolean {
  const script = process.argv[1];
  // Bundlers inline this module into another entrypoint, so the file name must match too.
  const self = fileURLToPath(import.meta.url);
  return script !== undefined && self === resolve(script) && /migrate\.[cm]?[jt]s$/.test(self);
}

if (isEntrypoint()) {
  runMigrations(readDatabaseUrl())
    .then(() => {
      console.log("migrations applied");
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
}
