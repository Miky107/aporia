import type { AppServices } from "../../application/services.js";
import type { ErasureScope } from "../../application/account-service.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { consentListResponseSchema, eraseBodySchema } from "../schemas/data.js";

export function dataRoutes(services: Pick<AppServices, "account">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "requestExport",
      method: "post",
      path: "/me/export",
      responses: { 202: null },
      handler: async () => {
        await services.account.requestExport();
        return { status: 202 };
      },
    }),
    defineRoute({
      operationId: "requestErasure",
      method: "post",
      path: "/me/erase",
      body: eraseBodySchema,
      responses: { 202: null },
      handler: async ({ body }) => {
        const scope: ErasureScope =
          body.scope === "thread" ? { scope: "thread", threadId: body.threadId } : { scope: "account" };
        await services.account.requestErasure(scope);
        return { status: 202 };
      },
    }),
    defineRoute({
      operationId: "listConsents",
      method: "get",
      path: "/me/consents",
      responses: { 200: consentListResponseSchema },
      handler: async () => ({ status: 200, body: await services.account.listConsents() }),
    }),
  ];
}
