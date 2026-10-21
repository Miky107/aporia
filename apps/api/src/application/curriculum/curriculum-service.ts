import type { CoverageRow, CurriculumVersion, Job as JobView } from "@aporia/core/generated";
import { reduceCoverageSummaries } from "@aporia/graph";
import { createHash } from "node:crypto";
import { invalid, notFound } from "../../domain/errors.js";
import {
  CURRICULUM_COMPILE_JOB_KIND,
  type CoverageReader,
  type CurriculumCompileOptions,
  type CurriculumCompilePayload,
  type CurriculumStore,
} from "../../ports/curriculum.js";
import type { JobQueue } from "../../ports/jobs.js";
import type { MaterialsService } from "../../ports/materials.js";
import type { ThreadService } from "../thread-service.js";
import { coverageView, curriculumView, jobView } from "./curriculum-views.js";

/** One initial attempt and one retry; each attempt calls the model once, so a request costs at most two calls. */
export const COMPILE_MAX_ATTEMPTS = 2;

export interface CurriculumServiceDeps {
  readonly threads: Pick<ThreadService, "require">;
  readonly store: CurriculumStore;
  readonly coverage: CoverageReader;
  readonly materials: Pick<MaterialsService, "get">;
  readonly jobs: JobQueue;
}

/** Every method checks that the thread belongs to the owner before it reads or writes anything. */
export interface CurriculumService {
  /** The latest version, or the one with this number. */
  read(ownerId: string, threadId: string, version?: number): Promise<CurriculumVersion>;
  /**
   * Enqueues a compile. A request while the same one is pending returns that job; a different goal or set of materials
   * is a separate job. Every named material must be the learner's and ready.
   */
  requestCompile(
    ownerId: string,
    threadId: string,
    options?: CurriculumCompileOptions,
  ): Promise<JobView>;
  coverage(ownerId: string, threadId: string): Promise<CoverageRow[]>;
}

export function createCurriculumService(deps: CurriculumServiceDeps): CurriculumService {
  const { threads, store, jobs } = deps;
  const coverageReader = deps.coverage;
  return {
    read: async (ownerId, threadId, version) => {
      await threads.require(ownerId, threadId);
      const stored =
        version === undefined
          ? await store.latest(ownerId, threadId)
          : await store.getVersion(ownerId, threadId, version);
      if (stored === null) throw notFound("curriculum");
      return curriculumView(stored);
    },
    requestCompile: async (ownerId, threadId, options = {}) => {
      await threads.require(ownerId, threadId);
      await requireReadyMaterials(deps.materials, ownerId, options.materialIds ?? []);
      const payload: CurriculumCompilePayload = { threadId, ...options };
      const job = await jobs.enqueue(CURRICULUM_COMPILE_JOB_KIND, ownerId, payload, {
        dedupeKey: dedupeKeyOf(threadId, options),
        maxAttempts: COMPILE_MAX_ATTEMPTS,
      });
      return jobView(job);
    },
    coverage: async (ownerId, threadId) => {
      await threads.require(ownerId, threadId);
      const summaries = await coverageReader.listForThread(ownerId, threadId);
      return reduceCoverageSummaries(summaries).map(coverageView);
    },
  };
}

/** Every named material must belong to the owner and be ready; a missing one is 404, one still processing is 400. */
async function requireReadyMaterials(
  store: Pick<MaterialsService, "get">,
  ownerId: string,
  materialIds: readonly string[],
): Promise<void> {
  const found = await Promise.all(
    [...new Set(materialIds)].map((materialId) => store.get(ownerId, materialId)),
  );
  for (const material of found) {
    if (material === undefined) throw notFound("material");
    if (material.status !== "ready") throw invalid("material is not ready");
  }
}

/** A plain request keeps the one-job-per-thread key; a request with its own goal or materials gets a key of its own. */
function dedupeKeyOf(threadId: string, options: CurriculumCompileOptions): string {
  const base = `${CURRICULUM_COMPILE_JOB_KIND}:${threadId}`;
  if (options.goal === undefined && options.materialIds === undefined) return base;
  const scope = createHash("sha256").update(JSON.stringify(options)).digest("hex").slice(0, 16);
  return `${base}:${scope}`;
}
