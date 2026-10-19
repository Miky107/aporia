import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { momentParamsSchema } from "../schemas/common.js";
import { pinMomentBodySchema } from "../schemas/moment.js";

export function momentRoutes(services: Pick<AppServices, "moments">): readonly RouteEntry[] {
  return [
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
        await services.moments.pin(userId, params.sessionId, params.momentId, body.name);
        return { status: 204 };
      },
    }),
  ];
}
