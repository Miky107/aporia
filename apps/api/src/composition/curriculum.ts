import type { ModelRuntime, RunContext } from "@aporia/model-runtime";
import { curriculumCompileTask } from "@aporia/tutor";
import { createCompileHandler } from "../application/curriculum/compile-handler.js";
import { createCurriculumSource } from "../application/curriculum/source.js";
import { createTaskCurriculumDrafter } from "../infrastructure/curriculum/task-drafter.js";
import { CURRICULUM_COMPILE_JOB_KIND } from "../ports/curriculum.js";
import type { JobWorker } from "../ports/jobs.js";
import type { MaterialsStore } from "../ports/materials-store.js";
import type { Persistence } from "../ports/persistence.js";
import type { IdGenerator } from "../ports/runtime.js";

export interface CurriculumJobDeps {
  readonly persistence: Pick<Persistence, "threads" | "curriculum">;
  readonly materials: Pick<MaterialsStore, "list" | "get">;
  readonly runtime: ModelRuntime;
  readonly ids: IdGenerator;
  readonly tenancy: RunContext["tenancy"];
}

/** Registers curriculum.compile on the worker that runs every other job. */
export function registerCurriculumCompile(worker: JobWorker, deps: CurriculumJobDeps): void {
  const source = createCurriculumSource({
    threads: deps.persistence.threads,
    materials: deps.materials,
    curriculum: deps.persistence.curriculum,
  });
  const drafter = createTaskCurriculumDrafter({
    task: curriculumCompileTask,
    run: (task, input, signal) => deps.runtime.run(task, input, backgroundContext(deps, signal)),
  });
  worker.register(
    CURRICULUM_COMPILE_JOB_KIND,
    createCompileHandler({ source, drafter, store: deps.persistence.curriculum }),
  );
}

/** A compile reads a whole library, so it gets more time than a notebook call; the job's own signal still applies. */
export const CURRICULUM_CALL_TIMEOUT_MS = 180_000;

/** Background runs are not turns: each call gets its own session and turn id, and an empty assembled context. */
function backgroundContext(deps: CurriculumJobDeps, signal: AbortSignal): RunContext {
  return {
    sessionId: deps.ids.next(),
    turnId: deps.ids.next(),
    assembled: { blocks: [] },
    signal: AbortSignal.any([signal, AbortSignal.timeout(CURRICULUM_CALL_TIMEOUT_MS)]),
    tenancy: deps.tenancy,
    aiMode: "live",
  };
}
