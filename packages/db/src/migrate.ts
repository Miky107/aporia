import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { readDatabaseUrl } from "./config";

export const DEFAULT_MIGRATIONS_FOLDER = fileURLToPath(new URL("../migrations", import.meta.url));

// Applies pending migrations using a single connection (migrations run in their own transactions).
export async function runMigrations(
  url: string,
  migrationsFolder: string = DEFAULT_MIGRATIONS_FOLDER,
): Promise<void> {
  const sql = postgres(url, { max: 1 });
  try {
    await migrate(drizzle(sql), { migrationsFolder });
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function isEntrypoint(): boolean {
  const script = process.argv[1];
  return script !== undefined && fileURLToPath(import.meta.url) === resolve(script);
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
