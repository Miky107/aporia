import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { sessionParamsSchema } from "../schemas/common.js";
import { utteranceBodySchema } from "../schemas/utterance.js";

export function turnRoutes(services: Pick<AppServices, "turns">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "submitTurn",
      method: "post",
      path: "/sessions/{sessionId}/turns",
      params: sessionParamsSchema,
      body: utteranceBodySchema,
      responses: { 202: null },
      handler: async ({ params, body, userId }) => {
        // Replayed duplicates also answer 202; a conflicting duplicate throws and becomes 409.
        await services.turns.submit(userId, params.sessionId, {
          clientSeq: body.clientSeq,
          fromMomentId: body.fromMomentId,
          body,
        });
        return { status: 202 };
      },
    }),
  ];
}
