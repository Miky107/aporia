import { ConsentSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { eraseBodySchema } from "../schemas/requests.js";

export function dataRoutes(services: Pick<AppServices, "account">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "requestExport",
      method: "post",
      path: "/me/export",
      responses: { 202: null },
      handler: async ({ userId }) => {
        await services.account.requestExport(userId);
        return { status: 202 };
      },
    }),
    defineRoute({
      operationId: "requestErasure",
      method: "post",
      path: "/me/erase",
      body: eraseBodySchema,
      responses: { 202: null },
      handler: async ({ body, userId }) => {
        await services.account.requestErasure(userId, body);
        return { status: 202 };
      },
    }),
    defineRoute({
      operationId: "listConsents",
      method: "get",
      path: "/me/consents",
      responses: { 200: z.array(ConsentSchema) },
      handler: async ({ userId }) => ({ status: 200, body: await services.account.listConsents(userId) }),
    }),
  ];
}
