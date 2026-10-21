import {
  CoverageRowSchema,
  CurriculumCompileRequestSchema,
  CurriculumVersionSchema,
  JobSchema,
} from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { threadParamsSchema } from "../schemas/requests.js";

type CurriculumRouteServices = Pick<AppServices, "curriculum">;

const curriculumQuerySchema = z.object({ version: z.coerce.number().int().min(1).optional() });

/** Curriculum versions, compile requests and coverage of one thread (ADR-036). */
export function curriculumRoutes(services: CurriculumRouteServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getCurriculum",
      method: "get",
      path: "/threads/{threadId}/curriculum",
      params: threadParamsSchema,
      query: curriculumQuerySchema,
      responses: { 200: CurriculumVersionSchema },
      handler: async ({ params, query, userId }) => ({
        status: 200,
        body: await services.curriculum.read(userId, params.threadId, query.version),
      }),
    }),
    defineRoute({
      operationId: "compileCurriculum",
      method: "post",
      path: "/threads/{threadId}/curriculum/compile",
      params: threadParamsSchema,
      body: CurriculumCompileRequestSchema.optional(),
      responses: { 202: JobSchema },
      handler: async ({ params, body, userId }) => ({
        status: 202,
        body: await services.curriculum.requestCompile(userId, params.threadId, body ?? {}),
      }),
    }),
    defineRoute({
      operationId: "getCoverage",
      method: "get",
      path: "/threads/{threadId}/coverage",
      params: threadParamsSchema,
      responses: { 200: z.array(CoverageRowSchema) },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: await services.curriculum.coverage(userId, params.threadId),
      }),
    }),
  ];
}
