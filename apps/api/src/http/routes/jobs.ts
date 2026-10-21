import { JobSchema, type Job as JobView } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import type { Job } from "../../ports/jobs.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { HttpProblem } from "../problem.js";

const jobParamsSchema = z.object({ jobId: z.uuid() });

function jobNotFound(): HttpProblem {
  return new HttpProblem(
    { status: 404, code: "not-found", title: "Not found" },
    "No job matches this id",
  );
}

function jobFinished(): HttpProblem {
  return new HttpProblem(
    { status: 409, code: "job-finished", title: "Job already finished" },
    "This job has already finished",
  );
}

/** The public view: no owner, payload or lease. */
function jobView(job: Job): JobView {
  return {
    id: job.id,
    kind: job.kind,
    status: job.status,
    attempt: job.attempt,
    progress: job.progress,
    resultRef: job.resultRef,
  };
}

async function requireJob(
  services: Pick<AppServices, "jobs">,
  userId: string,
  jobId: string,
): Promise<Job> {
  const job = await services.jobs.get(userId, jobId);
  if (job === null) throw jobNotFound();
  return job;
}

export function jobRoutes(services: Pick<AppServices, "jobs">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getJob",
      method: "get",
      path: "/jobs/{jobId}",
      params: jobParamsSchema,
      responses: { 200: JobSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: jobView(await requireJob(services, userId, params.jobId)),
      }),
    }),
    defineRoute({
      operationId: "cancelJob",
      method: "delete",
      path: "/jobs/{jobId}",
      params: jobParamsSchema,
      responses: { 202: JobSchema },
      handler: async ({ params, userId }) => {
        await requireJob(services, userId, params.jobId);
        if (!(await services.jobs.cancel(userId, params.jobId))) throw jobFinished();
        return { status: 202, body: jobView(await requireJob(services, userId, params.jobId)) };
      },
    }),
  ];
}
