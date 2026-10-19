import type { AppServices } from "../../application/services.js";
import { API_BASE_PATH, defineRoute, type RouteEntry } from "../route.js";
import { threadParamsSchema } from "../schemas/common.js";
import { startSessionResponseSchema } from "../schemas/session.js";

export function sessionRoutes(services: Pick<AppServices, "sessions">): readonly RouteEntry[] {
  return [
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
  ];
}
