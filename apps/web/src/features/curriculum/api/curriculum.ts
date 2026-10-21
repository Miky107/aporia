import {
  CurriculumCompileRequestSchema,
  CurriculumVersionSchema,
  JobSchema,
} from "@aporia/core/generated";

import type { FetchLike } from "../../session/api/http";
import { requestJson } from "./http";
import type { CompileInput, CurriculumQuery, CurriculumVersion, Job } from "./types";

function curriculumPath(threadId: string): string {
  return `/threads/${encodeURIComponent(threadId)}/curriculum`;
}

/**
 * GET /threads/{threadId}/curriculum: the newest compiled curriculum, or one version when `version` is set.
 * Versions are immutable. The query string carries `version` only when it is given; this read never compiles.
 */
export function getCurriculum(
  threadId: string,
  options: CurriculumQuery = {},
  fetchImpl?: FetchLike,
): Promise<CurriculumVersion> {
  const query = new URLSearchParams();
  if (options.version !== undefined) {
    query.set("version", String(options.version));
  }
  return requestJson(
    { method: "GET", path: curriculumPath(threadId), query },
    CurriculumVersionSchema,
    fetchImpl,
  );
}

/**
 * POST /threads/{threadId}/curriculum/compile: enqueues the curriculum.compile job (202). Repeating the request
 * while the job is pending returns the same job; poll GET /jobs/{jobId} for its result. A goal or a set of
 * materials narrows the compile; without them no body is sent and the server uses the thread's own.
 */
export async function requestCompile(
  threadId: string,
  input: CompileInput = {},
  fetchImpl?: FetchLike,
): Promise<Job> {
  const body = CurriculumCompileRequestSchema.parse(input);
  const empty = body.goal === undefined && body.materialIds === undefined;
  return await requestJson(
    { method: "POST", path: `${curriculumPath(threadId)}/compile`, ...(empty ? {} : { body }) },
    JobSchema,
    fetchImpl,
  );
}
