import { NotebookSchema, ThreadSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { threadView } from "../../application/views.js";
import { defineRoute, type RouteEntry } from "../route.js";
import {
  createThreadBodySchema,
  listThreadsQuerySchema,
  pageQuerySchema,
  threadSearchQuerySchema,
  patchThreadBodySchema,
  threadParamsSchema,
} from "../schemas/requests.js";

type ThreadRouteServices = Pick<AppServices, "threads" | "notebook">;

export function threadRoutes(services: ThreadRouteServices): readonly RouteEntry[] {
  return [
    ...threadCollectionRoutes(services),
    ...threadItemRoutes(services),
    ...threadNotebookRoutes(services),
  ];
}

function threadCollectionRoutes(services: ThreadRouteServices): readonly RouteEntry[] {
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
      operationId: "searchThreads",
      method: "get",
      path: "/threads/search",
      query: threadSearchQuerySchema,
      responses: { 200: z.array(ThreadSchema) },
      handler: async ({ query, userId }) => {
        const threads = await services.threads.search(userId, {
          query: query.q,
          state: query.state,
          limit: query.limit,
        });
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
        const thread = await services.threads.create({
          ownerId: userId,
          goal: body.goal,
          lang: body.lang,
        });
        return { status: 201, body: threadView(thread) };
      },
    }),
  ];
}

function threadItemRoutes(services: ThreadRouteServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getThread",
      method: "get",
      path: "/threads/{threadId}",
      params: threadParamsSchema,
      responses: { 200: ThreadSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: threadView(await services.threads.require(userId, params.threadId)),
      }),
    }),
    defineRoute({
      operationId: "patchThread",
      method: "patch",
      path: "/threads/{threadId}",
      params: threadParamsSchema,
      body: patchThreadBodySchema,
      responses: { 200: ThreadSchema },
      handler: async ({ params, body, userId }) => ({
        status: 200,
        body: threadView(
          await services.threads.updateThread(userId, params.threadId, {
            title: body.title,
            lang: body.lang,
            mode: body.mode,
          }),
        ),
      }),
    }),
    defineRoute({
      operationId: "archiveThread",
      method: "post",
      path: "/threads/{threadId}/archive",
      params: threadParamsSchema,
      responses: { 200: ThreadSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: threadView(await services.threads.archive(userId, params.threadId)),
      }),
    }),
    defineRoute({
      operationId: "unarchiveThread",
      method: "post",
      path: "/threads/{threadId}/unarchive",
      params: threadParamsSchema,
      responses: { 200: ThreadSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: threadView(await services.threads.unarchive(userId, params.threadId)),
      }),
    }),
  ];
}

function threadNotebookRoutes(services: ThreadRouteServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getNotebook",
      method: "get",
      path: "/threads/{threadId}/notebook",
      params: threadParamsSchema,
      query: pageQuerySchema,
      responses: { 200: NotebookSchema },
      handler: async ({ params, query, userId }) => ({
        status: 200,
        body: await services.notebook.forThread(userId, params.threadId, query),
      }),
    }),
  ];
}
