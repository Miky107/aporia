import { JobSchema } from "@aporia/core/generated";

import type { FetchLike } from "../../session/api/http";
import { CurriculumApiError, requestJson } from "./http";
import type { Job } from "./types";

function jobPath(jobId: string): string {
  return `/jobs/${encodeURIComponent(jobId)}`;
}

/** GET /jobs/{jobId}: the status of one background job of the signed-in person. */
export function getJob(jobId: string, fetchImpl?: FetchLike): Promise<Job> {
  return requestJson({ method: "GET", path: jobPath(jobId) }, JobSchema, fetchImpl);
}

/**
 * DELETE /jobs/{jobId}: asks the job to stop (202) and returns its status. A job that already finished answers
 * 409 job-finished; that resolves to null so the caller reads the final status instead of showing an error.
 */
export async function cancelJob(jobId: string, fetchImpl?: FetchLike): Promise<Job | null> {
  try {
    return await requestJson({ method: "DELETE", path: jobPath(jobId) }, JobSchema, fetchImpl);
  } catch (error) {
    if (error instanceof CurriculumApiError && error.status === 409) {
      return null;
    }
    throw error;
  }
}

/** The last three statuses are final. */
export function isJobFinal(job: Job): boolean {
  return job.status === "succeeded" || job.status === "failed" || job.status === "cancelled";
}
