import { defineConfig } from "drizzle-kit";

// DATABASE_URL is only needed by db:migrate and db:studio; db:generate works without a database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  schemaFilter: [
    "knowledge",
    "learner",
    "project",
    "interaction",
    "security",
    "ai",
    "graph",
    "auth",
    "materials",
  ],
  dbCredentials: { url: process.env["DATABASE_URL"] ?? "" },
  strict: true,
  verbose: true,
});
