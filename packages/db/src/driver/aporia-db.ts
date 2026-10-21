import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "../schema/index";

export type AporiaSchema = typeof schema;

// The postgres-js handle, the same type AporiaDb had before the driver port. apps/api and other callers keep their
// typed results (`.count`, `.rows`, indexing) through it. Driver code and repositories take AporiaDriverDb instead.
export type AporiaDb = PostgresJsDatabase<AporiaSchema>;

// Driver-neutral drizzle handle. PostgresJsDatabase and PgliteDatabase both extend PgDatabase, so the driver port and
// repositories written against this type run on either driver. Query results are typed `unknown` here; read them
// through rowsOf / rowCountOf (driver/result.ts), never through `.count` or `.rows` directly.
export type AporiaDriverDb = PgDatabase<PgQueryResultHKT, AporiaSchema>;

export type AporiaTx = Parameters<Parameters<AporiaDriverDb["transaction"]>[0]>[0];
