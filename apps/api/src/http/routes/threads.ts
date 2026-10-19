import type { AppServices } from "../../application/services.js";
import { threadView } from "../../application/views.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { threadParamsSchema } from "../schemas/common.js";
import { notebookResponseSchema } from "../schemas/notebook.js";
import {
  createThreadBodySchema,
  listThreadsQuerySchema,
  threadListResponseSchema,
  threadResponseSchema,
} from "../schemas/thread.js";

export function threadRoutes(services: Pick<AppServices, "threads" | "notebook">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listThreads",
      method: "get",
      path: "/threads",
      query: listThreadsQuerySchema,
      responses: { 200: threadListResponseSchema },
      handler: async ({ query, userId }) => {
        const threads = await services.threads.list(userId, query.state);
        return { status: 200, body: threads.map((thread) => threadView(thread)) };
      },
    }),
    defineRoute({
      operationId: "createThread",
      method: "post",
      path: "/threads",
      body: createThreadBodySchema,
      responses: { 201: threadResponseSchema },
      handler: async ({ body, userId }) => {
        const thread = await services.threads.create({ ownerId: userId, goal: body.goal, lang: body.lang });
        return { status: 201, body: threadView(thread) };
      },
    }),
    defineRoute({
      operationId: "getNotebook",
      method: "get",
      path: "/threads/{threadId}/notebook",
      params: threadParamsSchema,
      responses: { 200: notebookResponseSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: await services.notebook.forThread(userId, params.threadId),
      }),
    }),
  ];
}
