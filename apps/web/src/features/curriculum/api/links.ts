import { ConceptLinkSchema, LinkPageSchema } from "@aporia/core/generated";

import type { FetchLike } from "../../session/api/http";
import { requestJson } from "./http";
import type { ConceptLink, LinkPage, LinkQuery } from "./types";

function linkQuery(filter: LinkQuery): URLSearchParams {
  const query = new URLSearchParams();
  const entries: [string, string | number | undefined][] = [
    ["status", filter.status],
    ["threadId", filter.threadId],
    ["limit", filter.limit],
    ["cursor", filter.cursor],
  ];
  for (const [key, value] of entries) {
    if (value !== undefined) query.set(key, String(value));
  }
  return query;
}

/**
 * GET /links: one keyset page of the learner's concept links, newest first. Filters are optional; `threadId`
 * keeps the links with at least one end in that thread. A bare status is the shorthand used by the path page.
 */
export function listLinks(
  filter: LinkQuery | LinkQuery["status"] = {},
  fetchImpl?: FetchLike,
): Promise<LinkPage> {
  const query = linkQuery(typeof filter === "string" ? { status: filter } : filter);
  return requestJson({ method: "GET", path: "/links", query }, LinkPageSchema, fetchImpl);
}

/** POST /links/{linkId}/confirm or /reject: the learner's decision on a suggested link. */
export function decideLink(
  linkId: string,
  decision: "confirm" | "reject",
  fetchImpl?: FetchLike,
): Promise<ConceptLink> {
  return requestJson(
    { method: "POST", path: `/links/${encodeURIComponent(linkId)}/${decision}` },
    ConceptLinkSchema,
    fetchImpl,
  );
}
