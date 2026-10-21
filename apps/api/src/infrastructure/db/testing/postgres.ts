import { spawnSync } from "node:child_process";
import {
  createClient,
  createPostgresDriver,
  runMigrations,
  type AporiaClient,
  type DbDriver,
} from "@aporia/db";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";

export const SKIP_REASON =
  "Docker is not available, so the PostgreSQL persistence tests are skipped";
const APP_LOGIN_ROLE = "aporia_api_test_login";
const APP_LOGIN_PASSWORD = "aporia_api_test_login_password";

export function isDockerAvailable(): boolean {
  return spawnSync("docker", ["info"], { stdio: "ignore", timeout: 15_000 }).status === 0;
}

/** Testcontainers only probes DOCKER_HOST and the default socket; adopt the active docker context otherwise. */
function ensureDockerHost(): void {
  if (process.env["DOCKER_HOST"] !== undefined) return;
  const result = spawnSync(
    "docker",
    ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
    { encoding: "utf8" },
  );
  const host = result.stdout.trim();
  if (result.status === 0 && host.startsWith("unix://") && host !== "unix:///var/run/docker.sock") {
    process.env["DOCKER_HOST"] = host;
    process.env["TESTCONTAINERS_RYUK_DISABLED"] ??= "true";
  }
}

export interface TestDatabase {
  /** Login role inheriting aporia_app (NOBYPASSRLS): RLS applies, like production. */
  readonly app: AporiaClient;
  /** The same login role as `app`, through the driver port (the handle the production composition uses). */
  readonly driver: DbDriver;
  /** Superuser connection for seeding. */
  readonly admin: AporiaClient;
  stop(): Promise<void>;
}

/** One pgvector container, migrated, with an RLS-subject login role. */
export async function startTestDatabase(): Promise<TestDatabase> {
  ensureDockerHost();
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    "pgvector/pgvector:pg16",
  )
    .withDatabase("aporia")
    .withUsername("postgres")
    .withPassword("postgres")
    .start();
  const adminUrl = container.getConnectionUri();
  await runMigrations(adminUrl);
  const admin = createClient(adminUrl, { maxConnections: 2 });
  await admin.sql.unsafe(
    `CREATE ROLE ${APP_LOGIN_ROLE} LOGIN PASSWORD '${APP_LOGIN_PASSWORD}' IN ROLE aporia_app`,
  );
  const url = new URL(adminUrl);
  url.username = APP_LOGIN_ROLE;
  url.password = APP_LOGIN_PASSWORD;
  const app = createClient(url.toString(), { maxConnections: 5 });
  const driver = createPostgresDriver({ url: url.toString(), maxConnections: 5 });
  return {
    app,
    driver,
    admin,
    stop: async () => {
      await Promise.all([app.close(), driver.close(), admin.close()]);
      await container.stop();
    },
  };
}
