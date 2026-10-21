import { fileURLToPath } from "node:url";

// packages/db/migrations: the journal and SQL that both drivers apply. The SQL is never edited per driver.
export const DEFAULT_MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../migrations", import.meta.url),
);
