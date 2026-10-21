import { MomentListSchema } from "@aporia/core/generated";
import type { AppServices } from "../../application/services.js";
import type { MomentFigure, MomentPage } from "../../ports/moment-pages.js";
import { defineRoute, type RouteEntry } from "../route.js";
import {
  momentParamsSchema,
  pageQuerySchema,
  pinMomentBodySchema,
  threadParamsSchema,
} from "../schemas/requests.js";

function momentView(page: MomentPage) {
  return {
    id: page.id,
    threadId: page.threadId,
    sessionId: page.sessionId,
    turnId: page.turnId,
    title: page.title,
    figNumber: page.figNumber,
    pinnedName: page.pinnedName,
    createdAt: page.createdAt.toISOString(),
  };
}

/** The latest moment carries its figure, so the panel can rebuild it on reload without a second read. */
function latestView(figure: MomentFigure) {
  return { ...momentView(figure), spec: figure.spec, userParams: figure.userParams };
}

export function momentRoutes(services: Pick<AppServices, "moments">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listThreadMoments",
      method: "get",
      path: "/threads/{threadId}/moments",
      params: threadParamsSchema,
      query: pageQuerySchema,
      responses: { 200: MomentListSchema },
      handler: async ({ params, query, userId }) => {
        const list = await services.moments.list(userId, params.threadId, query);
        return {
          status: 200,
          body: {
            items: list.items.map(momentView),
            nextCursor: list.nextCursor,
            latest: list.latest === null ? null : latestView(list.latest),
          },
        };
      },
    }),
    defineRoute({
      operationId: "focusMoment",
      method: "post",
      path: "/sessions/{sessionId}/moments/{momentId}/focus",
      params: momentParamsSchema,
      responses: { 204: null },
      handler: async ({ params, userId }) => {
        await services.moments.focus(userId, params.sessionId, params.momentId);
        return { status: 204 };
      },
    }),
    defineRoute({
      operationId: "pinMoment",
      method: "post",
      path: "/sessions/{sessionId}/moments/{momentId}/pin",
      params: momentParamsSchema,
      body: pinMomentBodySchema,
      responses: { 204: null },
      handler: async ({ params, body, userId }) => {
        await services.moments.pin(userId, params.sessionId, params.momentId, body?.name);
        return { status: 204 };
      },
    }),
  ];
}
