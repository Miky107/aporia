import type { GraderId } from "./ids";
import { gradeContains } from "./contains";
import { gradeFieldMatch } from "./field-match";
import { gradeJsonPathEquals } from "./json-path-equals";
import { gradeRange } from "./range";
import { gradeSchema } from "./schema";
import type { Grader } from "./types";

/** Declarative map from grader id (as written in case YAML) to its implementation. */
export const GRADERS: Readonly<Record<GraderId, Grader>> = {
  schema: gradeSchema,
  "field-match": gradeFieldMatch,
  range: gradeRange,
  contains: gradeContains,
  "json-path-equals": gradeJsonPathEquals,
};
