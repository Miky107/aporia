import type { ExecOutcome } from "../../domain/exec";
import type { TaskExecutor, TaskInput } from "../../runners/l1/task-executor";
import { readCassette } from "./io";
import { cassetteKey } from "./key";
import type { Cassette } from "./schema";

const failure = (task: TaskInput, kind: string, reason: string): ExecOutcome => ({
  output: { error: { kind, causes: [reason] } },
  meta: {
    providerProfile: "replay",
    modelId: "replay",
    promptVersion: null,
    templateHash: null,
    structuredTier: null,
    repaired: false,
    usage: { inputTokens: 0, outputTokens: 0 },
    costMicroUsd: 0,
    latencyMs: 0,
    ttftMs: null,
    source: "replay",
  },
});

const served = (cassette: Cassette): ExecOutcome => ({ output: cassette.output, meta: { ...cassette.meta, source: "replay" } });

/**
 * Replays recorded outcomes with zero model calls. A missing, malformed or stale cassette is an explicit failure
 * (`cassette_missing` / `cassette_stale`), never a live call and never a silent pass.
 */
export function createReplayExecutor(root: string): TaskExecutor {
  return {
    name: "replay",
    execute: async (task) => {
      const read = await readCassette(root, task.caseId);
      if (!read.ok) {
        return failure(task, "cassette_missing", read.reason);
      }
      if (read.cassette.key !== cassetteKey(task)) {
        return failure(task, "cassette_stale", `cassette for ${task.caseId} was recorded for a different input; re-record with APORIA_EVALS_RECORD=1`);
      }
      return served(read.cassette);
    },
  };
}
