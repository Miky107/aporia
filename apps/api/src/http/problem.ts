import type { DomainErrorKind } from "../domain/errors.js";

export interface ProblemIssue {
  readonly source: "path" | "query" | "body" | "response";
  readonly path: string;
  readonly message: string;
}

/** An HTTP failure rendered as RFC 9457 problem+json. */
export interface ProblemTemplate {
  readonly status: number;
  readonly code: string;
  readonly title: string;
}

export class HttpProblem extends Error {
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly issues: readonly ProblemIssue[];

  constructor(template: ProblemTemplate, message: string, issues: readonly ProblemIssue[] = []) {
    super(message);
    this.name = "HttpProblem";
    this.status = template.status;
    this.code = template.code;
    this.title = template.title;
    this.issues = issues;
  }
}

export const DOMAIN_PROBLEMS: Readonly<Record<DomainErrorKind, { status: number; code: string; title: string }>> = {
  not_found: { status: 404, code: "not-found", title: "Not found" },
  conflict: { status: 409, code: "conflict", title: "Conflict" },
  not_implemented: { status: 501, code: "not-implemented", title: "Not implemented" },
};

export const PROBLEM_TYPE_BASE = "https://aporia.dev/problems/";

export function problemBody(problem: HttpProblem, instance: string): Record<string, unknown> {
  return {
    type: `${PROBLEM_TYPE_BASE}${problem.code}`,
    title: problem.title,
    status: problem.status,
    detail: problem.message,
    instance,
    ...(problem.issues.length > 0 ? { errors: problem.issues } : {}),
  };
}
