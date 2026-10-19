import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { caseSnapshotPath } from "./snapshot-path";
import type { TaskExecutor, TaskInput } from "./task-executor";

/** Decorator: runs the inner executor and stores its output as a snapshot for later fixture use. */
export function createRecordingExecutor(inner: TaskExecutor, snapshotDir: string): TaskExecutor {
  return {
    name: `record(${inner.name})`,
    execute: async (task: TaskInput) => {
      const output = await inner.execute(task);
      await saveSnapshot(caseSnapshotPath(snapshotDir, task.caseId), output);
      return output;
    },
  };
}

async function saveSnapshot(path: string, output: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(output, null, 2)}\n`, "utf8");
}
