import type { z } from "zod";
import { HttpProblem, type ProblemIssue } from "./problem.js";

type Source = ProblemIssue["source"];

interface FailureTemplate {
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly message: string;
  readonly exposeIssues: boolean;
}

const REQUEST_FAILURE: FailureTemplate = {
  status: 400,
  code: "validation-failed",
  title: "Request validation failed",
  message: "The request does not match the contract",
  exposeIssues: true,
};

/** Request mismatches are client errors (400). A response mismatch is a server bug (500) and is not echoed. */
const FAILURES: Readonly<Record<Source, FailureTemplate>> = {
  path: REQUEST_FAILURE,
  query: REQUEST_FAILURE,
  body: REQUEST_FAILURE,
  response: {
    status: 500,
    code: "response-mismatch",
    title: "Internal error",
    message: "Response does not match the contract",
    exposeIssues: false,
  },
};

interface RawIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

function toProblemIssues(issues: readonly RawIssue[], source: Source): ProblemIssue[] {
  return issues.map((issue) => ({
    source,
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
}

/** Parses `value` with `schema`, or throws the problem configured for `source`. */
export function parseWith<T extends z.ZodType>(schema: T, value: unknown, source: Source): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const template = FAILURES[source];
  const issues = template.exposeIssues ? toProblemIssues(result.error.issues, source) : [];
  throw new HttpProblem(template, template.message, issues);
}
