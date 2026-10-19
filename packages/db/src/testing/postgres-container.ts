import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";

export const PGVECTOR_IMAGE = "pgvector/pgvector:pg16";
const TEST_DATABASE = "aporia";
const SUPERUSER = "postgres";

export function startPgvectorContainer(): Promise<StartedPostgreSqlContainer> {
  return new PostgreSqlContainer(PGVECTOR_IMAGE)
    .withDatabase(TEST_DATABASE)
    .withUsername(SUPERUSER)
    .withPassword(SUPERUSER)
    .start();
}
