import type { Hono } from "hono";
import { AuthFailure, type AuthFailureCode } from "../../application/auth/auth-api.js";
import { DomainError } from "../../domain/errors.js";
import type { Logger } from "../../ports/observability.js";
import type { AppEnv } from "../env.js";
import { DOMAIN_PROBLEMS, HttpProblem, problemBody } from "../problem.js";
import { problemResponse } from "../responses.js";

function authFailureProblem(code: AuthFailureCode): HttpProblem {
  if (code === "not-found")
    return new HttpProblem(
      { status: 404, code: "not-found", title: "Not found" },
      "No account matches this request",
    );
  return new HttpProblem(
    { status: 403, code: "session-required", title: "Session required" },
    "This action needs a browser session; personal access tokens cannot perform it",
  );
}

/** Maps any thrown value to the problem sent to the client. Unknown failures never leak their message. */
export function toProblem(error: unknown): HttpProblem {
  if (error instanceof HttpProblem) return error;
  if (error instanceof DomainError) {
    const mapped = DOMAIN_PROBLEMS[error.kind];
    return new HttpProblem(mapped, error.message);
  }
  if (error instanceof AuthFailure) return authFailureProblem(error.code);
  return new HttpProblem(
    { status: 500, code: "internal", title: "Internal error" },
    "Unexpected error",
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function registerErrorHandling(app: Hono<AppEnv>, logger: Logger): void {
  app.onError((error, c) => {
    const problem = toProblem(error);
    if (problem.status >= 500) {
      logger.error(
        { requestId: c.get("requestId"), reason: errorMessage(error) },
        "request failed",
      );
    }
    return problemResponse(problemBody(problem, c.req.path), problem.status, problem.headers);
  });
  app.notFound((c) => {
    const problem = new HttpProblem(
      { status: 404, code: "not-found", title: "Not found" },
      "No route matches this request",
    );
    return problemResponse(problemBody(problem, c.req.path), 404);
  });
}
