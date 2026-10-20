import type { Hono } from "hono";
import { DomainError } from "../../domain/errors.js";
import type { Logger } from "../../ports/observability.js";
import type { AppEnv } from "../env.js";
import { DOMAIN_PROBLEMS, HttpProblem, problemBody } from "../problem.js";
import { problemResponse } from "../responses.js";

/** Maps any thrown value to the problem sent to the client. Unknown failures never leak their message. */
export function toProblem(error: unknown): HttpProblem {
  if (error instanceof HttpProblem) return error;
  if (error instanceof DomainError) {
    const mapped = DOMAIN_PROBLEMS[error.kind];
    return new HttpProblem(mapped, error.message);
  }
  return new HttpProblem({ status: 500, code: "internal", title: "Internal error" }, "Unexpected error");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function registerErrorHandling(app: Hono<AppEnv>, logger: Logger): void {
  app.onError((error, c) => {
    const problem = toProblem(error);
    if (problem.status >= 500) {
      logger.error({ requestId: c.get("requestId"), reason: errorMessage(error) }, "request failed");
    }
    return problemResponse(problemBody(problem, c.req.path), problem.status, problem.headers);
  });
  app.notFound((c) => {
    const problem = new HttpProblem({ status: 404, code: "not-found", title: "Not found" }, "No route matches this request");
    return problemResponse(problemBody(problem, c.req.path), 404);
  });
}
