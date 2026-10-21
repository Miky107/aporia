import { ConsentListSchema, ConsentStateSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { CURRENT_CONSENT_POLICY_VERSION } from "../../ports/consent.js";
import { defineRoute, type RouteEntry } from "../route.js";

/** One grant or revoke. The client names the policy version it saw; a version this build does not know is a 400. */
const consentChangeSchema = ConsentStateSchema.pick({
  purpose: true,
  granted: true,
  policyVersion: true,
}).extend({
  policyVersion: z.number().int().min(1).max(CURRENT_CONSENT_POLICY_VERSION),
});

export function consentRoutes(services: Pick<AppServices, "consents">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listConsents",
      method: "get",
      path: "/me/consents",
      responses: { 200: ConsentListSchema },
      handler: async ({ userId }) => ({ status: 200, body: await services.consents.list(userId) }),
    }),
    defineRoute({
      operationId: "setConsent",
      method: "put",
      path: "/me/consents",
      body: consentChangeSchema,
      responses: { 200: ConsentStateSchema },
      handler: async ({ body, userId }) => ({
        status: 200,
        body: await services.consents.set(userId, body),
      }),
    }),
  ];
}
