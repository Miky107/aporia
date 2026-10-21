// Shapes come from the generated OpenAPI types (contracts/openapi.yaml -> packages/core/generated).
// This is a type-only import: it is erased at build time.
import type {
  components,
  operations,
  CoverageRowSchema,
  CurriculumVersionSchema,
  JobSchema,
} from "@aporia/core/generated";
import type { z } from "zod";

export type CurriculumVersion = z.output<typeof CurriculumVersionSchema>;
export type CoverageRow = z.output<typeof CoverageRowSchema>;
export type Job = z.output<typeof JobSchema>;
export type CurriculumQuery = NonNullable<
  operations["getThreadsByThreadIdCurriculum"]["parameters"]["query"]
>;
export type ConceptLink = components["schemas"]["ConceptLink"];
export type LinkPage = components["schemas"]["LinkPage"];
export type LinkStatus = ConceptLink["status"];
export type LinkQuery = NonNullable<operations["getLinks"]["parameters"]["query"]>;
export type CompileInput = components["schemas"]["CurriculumCompileRequest"];
