import { SandboxLayerSchema } from "@aporia/core/generated";
import type { AppServices } from "../../application/services.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { sandboxGapBodySchema, sandboxParamsSchema } from "../schemas/requests.js";

/** The frame's contract: it hands the code the moment's model and params as JSON, nothing else. */
const SANDBOX_CONTRACT = "model-json-v1";

/** Slow-layer code for the sandboxed frame (ADR-029), never cached, and the frame's one gap report per layer. */
export function sandboxRoutes(services: Pick<AppServices, "slowLayers">): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getSandbox",
      method: "get",
      path: "/sandboxes/{sandboxRef}",
      params: sandboxParamsSchema,
      responses: { 200: SandboxLayerSchema },
      handler: async ({ params, userId }) => {
        const layer = await services.slowLayers.get(userId, params.sandboxRef);
        return {
          status: 200,
          headers: { "cache-control": "no-store" },
          body: {
            sandboxRef: layer.sandboxRef,
            momentId: layer.momentId,
            kind: layer.kind,
            code: layer.code,
            contract: SANDBOX_CONTRACT,
          },
        };
      },
    }),
    defineRoute({
      operationId: "reportSandboxGap",
      method: "post",
      path: "/sandboxes/{sandboxRef}/gap",
      params: sandboxParamsSchema,
      body: sandboxGapBodySchema,
      responses: { 204: null },
      handler: async ({ params, body, userId }) => {
        await services.slowLayers.reportGap(userId, params.sandboxRef, body.reason);
        return { status: 204 };
      },
    }),
  ];
}
