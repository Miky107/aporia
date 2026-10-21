import { AgentListSchema } from "@aporia/core/generated";
import type { AppServices } from "../../application/services.js";
import { DOMAIN_PROBLEMS, HttpProblem } from "../problem.js";
import { defineRoute, type RouteEntry } from "../route.js";

/**
 * Coding agents detected on the desktop host. The route is always mounted, so the documented operation exists on every
 * runtime; hosted answers 404, because no agent directory is composed there.
 */
export function agentRoutes(services: AppServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listAgents",
      method: "get",
      path: "/settings/agents",
      responses: { 200: AgentListSchema },
      handler: async () => {
        const directory = services.agents;
        if (directory === undefined) {
          throw new HttpProblem(
            DOMAIN_PROBLEMS.not_found,
            "Coding agents are available only in the desktop runtime.",
            [],
          );
        }
        return { status: 200, body: { items: await directory.list() } };
      },
    }),
  ];
}
