import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { providerBodySchema } from "../schemas/settings.js";

export function settingsRoutes(services: Pick<AppServices, "settings">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "storeProviderCredential",
      method: "put",
      path: "/settings/providers",
      body: providerBodySchema,
      responses: { 204: null },
      handler: async ({ body }) => {
        await services.settings.storeProviderCredential({
          provider: body.provider,
          apiKey: body.apiKey,
          baseUrl: body.baseUrl,
        });
        return { status: 204 };
      },
    }),
  ];
}
