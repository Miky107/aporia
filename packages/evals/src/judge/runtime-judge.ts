import { randomUUID } from "node:crypto";
import type { ModelRuntime } from "@aporia/model-runtime";
import { contextFor } from "../executors/runtime/context";
import type { EnvRuntime } from "../executors/runtime/from-env";
import type { Judge } from "./judge";
import { judgeTask, RUBRIC_VERSION } from "./rubric";

const UNMETERED = { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } as const;

/** The rubric through the same model runtime and profile the runtime executor uses. */
export function createRuntimeJudge({ runtime, privacy }: { readonly runtime: ModelRuntime; readonly privacy: EnvRuntime["privacy"] }): Judge {
  return async (request, signal) => {
    const result = await runtime.run(judgeTask, request, {
      sessionId: `eval-judge:${request.caseId}`,
      turnId: randomUUID(),
      assembled: contextFor("judge.rubric", {}, {}),
      signal,
      tenancy: { mode: "cloud", privacy, budget: UNMETERED },
      aiMode: "live",
    });
    if (!result.ok) throw new Error(`judge call failed: ${result.error.kind}`);
    const { pass, score, rationale } = result.output;
    return { pass, score, rationale, rubricVersion: RUBRIC_VERSION };
  };
}
