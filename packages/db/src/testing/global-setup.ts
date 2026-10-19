import type { TestProject } from "vitest/node";
import { runMigrations } from "../migrate";
import type { TestDatabaseUrls } from "./database-urls";
import { provisionAppLogin } from "./app-role";
import { ensureDockerHost, isDockerAvailable, SKIP_REASON } from "./docker";
import { startPgvectorContainer } from "./postgres-container";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabase: TestDatabaseUrls | null;
  }
}

// Starts one pgvector/pgvector:pg16 container, applies migrations, and provides URLs.
// Without Docker it provides null and the database suites skip with SKIP_REASON.
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  ensureDockerHost();
  if (!isDockerAvailable()) {
    console.warn(`[@aporia/db] ${SKIP_REASON}`);
    project.provide("testDatabase", null);
    return () => Promise.resolve();
  }
  const container = await startPgvectorContainer();
  try {
    const adminUrl = container.getConnectionUri();
    await runMigrations(adminUrl);
    const appUrl = await provisionAppLogin(adminUrl);
    project.provide("testDatabase", { adminUrl, appUrl });
  } catch (error) {
    await container.stop();
    throw error;
  }
  return async () => {
    await container.stop();
  };
}
