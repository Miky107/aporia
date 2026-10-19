import { readFile } from "node:fs/promises";
import { caseSnapshotPath } from "./snapshot-path";
import type { TaskExecutor, TaskInput } from "./task-executor";

/** Serves canned outputs from `<fixturesDir>/<task>/<slug>.json`. */
export function createFixtureExecutor(fixturesDir: string): TaskExecutor {
  return {
    name: "fixture",
    execute: async (task: TaskInput) => {
      const path = caseSnapshotPath(fixturesDir, task.caseId);
      const text = await readFixture(path, task.caseId);
      return JSON.parse(text) as unknown;
    },
  };
}

async function readFixture(path: string, caseId: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch {
    throw new Error(`no fixture for ${caseId} at ${path}`);
  }
}
