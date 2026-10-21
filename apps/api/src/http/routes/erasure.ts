import { ErasureListSchema, ErasureSchema } from "@aporia/core/generated";
import { z } from "zod";
import { requireSession } from "../../application/auth/shared.js";
import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { eraseBodySchema, pageQuerySchema } from "../schemas/requests.js";

const erasureParamsSchema = z.object({ erasureId: z.uuid() });

/**
 * The erasure routes of ADR-025 (contracts/openapi.yaml, tag data). Requesting and cancelling need a browser session,
 * because requesting revokes the account's sessions and a personal access token must not be able to undo that.
 */
export function erasureRoutes(services: Pick<AppServices, "erasure">): readonly RouteEntry[] {
  const service = services.erasure;
  return [
    defineRoute({
      operationId: "requestErasure",
      method: "post",
      path: "/me/erase",
      body: eraseBodySchema,
      responses: { 202: ErasureSchema },
      handler: async ({ body, principal, userId }) => {
        requireSession(principal);
        return { status: 202, body: await service.request(userId, body) };
      },
    }),
    defineRoute({
      operationId: "listErasures",
      method: "get",
      path: "/me/erase",
      query: pageQuerySchema,
      responses: { 200: ErasureListSchema },
      handler: async ({ query, userId }) => ({
        status: 200,
        body: await service.list(userId, query),
      }),
    }),
    defineRoute({
      operationId: "getErasure",
      method: "get",
      path: "/me/erase/{erasureId}",
      params: erasureParamsSchema,
      responses: { 200: ErasureSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: await service.get(userId, params.erasureId),
      }),
    }),
    defineRoute({
      operationId: "cancelErasure",
      method: "post",
      path: "/me/erase/{erasureId}/cancel",
      params: erasureParamsSchema,
      responses: { 200: ErasureSchema },
      handler: async ({ params, principal, userId }) => {
        requireSession(principal);
        return { status: 200, body: await service.cancel(userId, params.erasureId) };
      },
    }),
  ];
}
