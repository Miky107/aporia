// Migrates a fresh on-disk PGlite database through the driver port and prints per-migration status, timings and size.
// Run: pnpm --filter @aporia/db exec tsx src/pglite/pglite-report.ts [--continue]
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPgliteDriver } from "../driver/pglite-driver";
import { applyMigrations } from "../migrations/runner";

function directoryBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? directoryBytes(path) : statSync(path).size;
  }
  return total;
}

async function main(): Promise<void> {
  const continueOnError = process.argv.includes("--continue");
  const dataDir = mkdtempSync(join(tmpdir(), "aporia-pglite-"));
  try {
    const coldStart = performance.now();
    const driver = await createPgliteDriver({ dataDir });
    const coldStartMs = Math.round(performance.now() - coldStart);
    const report = await applyMigrations(driver, { continueOnError });
    await driver.close();
    for (const result of report.results) {
      const failure = result.failure
        ? ` at chunk ${String(result.failure.statementIndex)} [${result.failure.code ?? "-"}] ${result.failure.message}`
        : "";
      console.log(
        `${result.tag.padEnd(34)} ${result.status.padEnd(16)} ${String(result.ms).padStart(6)} ms${failure}`,
      );
      if (result.failure)
        console.log(`    SQL: ${result.failure.statement.slice(0, 400).replace(/\s+/g, " ")}`);
    }
    console.log(
      JSON.stringify({
        ok: report.ok,
        coldStartMs,
        migrationMs: report.totalMs,
        dbBytes: directoryBytes(dataDir),
      }),
    );
    process.exitCode = report.ok ? 0 : 1;
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
}

await main();
