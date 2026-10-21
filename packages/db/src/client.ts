import type { Sql } from "postgres";
import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { readDatabaseUrl } from "./config";
import type { AporiaDb, AporiaDriverDb, AporiaSchema } from "./driver/aporia-db";
import * as schema from "./schema/index";

// AporiaDb stays the postgres-js handle, as before the driver port. Repositories take AporiaDriverDb, which runs on
// postgres-js and PGlite alike.
export type { AporiaDb, AporiaDriverDb, AporiaSchema };

export interface AporiaClient {
  /** The postgres-js handle (same type as AporiaDb). Use createPostgresDriver for the driver-port API. */
  readonly db: PostgresJsDatabase<AporiaSchema>;
  readonly sql: Sql;
  close(): Promise<void>;
}

export interface ClientOptions {
  readonly maxConnections?: number;
}

const DEFAULT_MAX_CONNECTIONS = 10;
const CLOSE_TIMEOUT_SECONDS = 5;

export function createClient(url: string, options: ClientOptions = {}): AporiaClient {
  const sql = postgres(url, { max: options.maxConnections ?? DEFAULT_MAX_CONNECTIONS });
  const db = drizzle(sql, { schema });
  return {
    db,
    sql,
    close: async () => {
      await sql.end({ timeout: CLOSE_TIMEOUT_SECONDS });
    },
  };
}

export function createClientFromEnv(options: ClientOptions = {}): AporiaClient {
  return createClient(readDatabaseUrl(), options);
}
