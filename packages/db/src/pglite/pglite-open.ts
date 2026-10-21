import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { vector } from "@electric-sql/pglite/vector";

// PGlite ships extensions as separate modules; they must be listed here or CREATE EXTENSION fails.
// vector (pgvector 0.8, HNSW): migration 0000. citext (contrib): migration 0007 (auth.users.email).
// The vector module is exported from @electric-sql/pglite 0.4.x only; 0.5.x dropped the ./vector subpath.
export const PGLITE_EXTENSIONS = { vector, citext } as const;

export interface PgliteOpenOptions {
  /** On-disk directory for the database. Omit for an in-memory database. */
  readonly dataDir?: string;
}

export function openPglite(options: PgliteOpenOptions = {}): Promise<PGlite> {
  // exactOptionalPropertyTypes: omit dataDir rather than passing undefined, so the in-memory default holds.
  if (options.dataDir === undefined) return PGlite.create({ extensions: PGLITE_EXTENSIONS });
  return PGlite.create({ dataDir: options.dataDir, extensions: PGLITE_EXTENSIONS });
}
