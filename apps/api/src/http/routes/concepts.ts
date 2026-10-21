// Concept link routes (ADR-036): concept search, the link list, and the learner's confirm or reject of a suggested link.
// Every route reads the signed-in learner's rows only. A link of another learner answers 404, the same as a missing one.
import { ConceptLinkSchema, ConceptSearchSchema, LinkPageSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { AppServices } from "../../application/services.js";
import { notFound } from "../../domain/errors.js";
import type { TitledConceptLink } from "../../ports/concept-links.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { pageQuerySchema } from "../schemas/requests.js";

type ConceptRouteServices = Pick<AppServices, "conceptLinks">;

/** The contract's bound on the search text. */
const CONCEPT_QUERY_MAX = 500;

const conceptSearchQuerySchema = z.object({ q: z.string().trim().min(1).max(CONCEPT_QUERY_MAX) });
const linkListQuerySchema = pageQuerySchema.extend({
  status: z.enum(["suggested", "confirmed", "rejected"]).optional(),
  threadId: z.uuid().optional(),
});
const linkParamsSchema = z.object({ linkId: z.string().min(1) });

/** The contract declares no 400 for a link id. A malformed id names no link, so it is answered as a missing one (404). */
function linkIdOf(raw: string): string {
  if (!z.uuid().safeParse(raw).success) throw notFound("link");
  return raw;
}

/** The contract's link fields only. The event ids are internal and never leave the server. */
function linkView(link: TitledConceptLink) {
  return {
    id: link.id,
    sessionId: link.sessionId,
    nodeAId: link.nodeAId,
    nodeBId: link.nodeBId,
    fromTitle: link.fromTitle,
    toTitle: link.toTitle,
    relation: link.relation,
    mapping: link.mapping,
    status: link.status,
    score: link.score,
    origin: link.origin,
    recordedAt: link.recordedAt.toISOString(),
    decidedAt: link.decidedAt?.toISOString() ?? null,
  };
}

export function conceptRoutes(services: ConceptRouteServices): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getConcepts",
      method: "get",
      path: "/concepts",
      query: conceptSearchQuerySchema,
      responses: { 200: ConceptSearchSchema },
      handler: async ({ query, userId }) => {
        const hits = await services.conceptLinks.searchConcepts(userId, query.q);
        return {
          status: 200,
          body: { items: hits.map((hit) => ({ conceptId: hit.conceptId, title: hit.title })) },
        };
      },
    }),
    defineRoute({
      operationId: "getLinks",
      method: "get",
      path: "/links",
      query: linkListQuerySchema,
      responses: { 200: LinkPageSchema },
      handler: async ({ query, userId }) => {
        const page = await services.conceptLinks.list(userId, query.status ?? null, {
          limit: query.limit,
          cursor: query.cursor,
          threadId: query.threadId,
        });
        return {
          status: 200,
          body: { items: page.items.map(linkView), nextCursor: page.nextCursor },
        };
      },
    }),
    defineRoute({
      operationId: "postLinksByLinkIdConfirm",
      method: "post",
      path: "/links/{linkId}/confirm",
      params: linkParamsSchema,
      responses: { 200: ConceptLinkSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: linkView(await services.conceptLinks.confirm(userId, linkIdOf(params.linkId))),
      }),
    }),
    defineRoute({
      operationId: "postLinksByLinkIdReject",
      method: "post",
      path: "/links/{linkId}/reject",
      params: linkParamsSchema,
      responses: { 200: ConceptLinkSchema },
      handler: async ({ params, userId }) => ({
        status: 200,
        body: linkView(await services.conceptLinks.reject(userId, linkIdOf(params.linkId))),
      }),
    }),
  ];
}
