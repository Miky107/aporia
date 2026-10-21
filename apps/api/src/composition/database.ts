import { applyMigrations, createPgliteDriver, firstFailure, type DbDriver } from "@aporia/db";
import { join } from "node:path";
import type { AppConfig } from "../config.js";
import { acquireDataDirLock } from "../infrastructure/process/data-dir-lock.js";

/** Subdirectory of APORIA_DATA_DIR that holds the PGlite database. Disposable: the log stays the source of truth. */
export const PGLITE_SUBDIR = "db";

/**
 * A database the process opened before composition. The root closes the driver at shutdown (persistence.close), and
 * `unlock` then releases the data-dir lock. Call it only after the root has drained.
 */
export interface OpenedDatabase {
  readonly driver: DbDriver;
  readonly unlock: () => void;
}

/**
 * Opens the database that needs async setup before composeRoot runs. Only PGlite qualifies: its driver is async, and
 * it must hold the data-dir lock before any file is touched. Postgres is opened synchronously by createStorage, and
 * memory needs nothing, so both return undefined here.
 */
export async function openDatabase(
  config: Pick<AppConfig, "APORIA_PERSISTENCE" | "APORIA_DATA_DIR">,
): Promise<OpenedDatabase | undefined> {
  if (config.APORIA_PERSISTENCE !== "pglite") return undefined;
  if (config.APORIA_DATA_DIR === undefined) {
    throw new Error("APORIA_PERSISTENCE=pglite requires APORIA_DATA_DIR");
  }
  // A second process on the same directory is refused here, before PGlite reads or writes anything.
  const lock = acquireDataDirLock(config.APORIA_DATA_DIR);
  try {
    const driver = await openMigrated(join(config.APORIA_DATA_DIR, PGLITE_SUBDIR));
    return {
      driver,
      unlock: () => {
        lock.release();
      },
    };
  } catch (error) {
    lock.release();
    throw error;
  }
}

/** Opens PGlite and applies the packaged migrations. A failed migration closes the database and throws. */
async function openMigrated(dbDir: string): Promise<DbDriver> {
  const driver = await createPgliteDriver({ dataDir: dbDir });
  try {
    const failed = firstFailure(await applyMigrations(driver));
    if (failed !== undefined) {
      throw new Error(
        `migration ${failed.tag} failed: ${failed.failure?.message ?? failed.status}`,
      );
    }
    return driver;
  } catch (error) {
    await driver.close();
    throw error;
  }
}
