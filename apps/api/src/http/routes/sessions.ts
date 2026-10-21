import { SessionSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { sessionView } from "../../application/views.js";
import { API_BASE_PATH, defineRoute, type RouteEntry } from "../route.js";
import {
  sessionParamsSchema,
  startSessionResponseSchema,
  threadParamsSchema,
} from "../schemas/requests.js";

export function sessionRoutes(services: Pick<AppServices, "sessions">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listThreadSessions",
      method: "get",
      path: "/threads/{threadId}/sessions",
      params: threadParamsSchema,
      responses: { 200: z.array(SessionSchema) },
      handler: async ({ params, userId }) => {
        const sessions = await services.sessions.listByThread(userId, params.threadId);
        return { status: 200, body: sessions.map((session) => sessionView(session)) };
      },
    }),
    defineRoute({
      operationId: "startSession",
      method: "post",
      path: "/threads/{threadId}/sessions",
      params: threadParamsSchema,
      responses: { 201: startSessionResponseSchema },
      handler: async ({ params, userId, origin }) => {
        const session = await services.sessions.start(userId, params.threadId);
        const streamUrl = `${origin}${API_BASE_PATH}/sessions/${session.id}/stream`;
        return { status: 201, body: { sessionId: session.id, streamUrl } };
      },
    }),
    defineRoute({
      operationId: "endSession",
      method: "post",
      path: "/sessions/{sessionId}/end",
      params: sessionParamsSchema,
      responses: { 200: SessionSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: sessionView(await services.sessions.end(userId, params.sessionId)),
      }),
    }),
  ];
}
