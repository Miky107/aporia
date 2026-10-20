import { NotebookSchema, ThreadSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { threadView } from "../../application/views.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { createThreadBodySchema, listThreadsQuerySchema, threadParamsSchema } from "../schemas/requests.js";

export function threadRoutes(services: Pick<AppServices, "threads" | "notebook">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listThreads",
      method: "get",
      path: "/threads",
      query: listThreadsQuerySchema,
      responses: { 200: z.array(ThreadSchema) },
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
      responses: { 201: ThreadSchema },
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
      responses: { 200: NotebookSchema },
      handler: async ({ params, userId }) => ({ status: 200, body: await services.notebook.forThread(userId, params.threadId) }),
    }),
  ];
}
