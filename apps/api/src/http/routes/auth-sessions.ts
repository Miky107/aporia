// Browser sessions and personal access tokens of the signed-in account (ADR-037). Creating and revoking tokens and
// listing or revoking sessions are session-only; the application layer answers 403 to personal access tokens.
import {
  AuthPersonalTokenCreatedSchema,
  AuthPersonalTokenRequestSchema,
  AuthPersonalTokenSchema,
  AuthSessionSchema,
} from "@aporia/core/generated";
import { z } from "zod";
import type { AuthApi } from "../../application/auth/auth-api.js";
import { createdTokenView, sessionView, tokenView } from "../auth-views.js";
import { HttpProblem } from "../problem.js";
import { defineRoute, type RouteEntry } from "../route.js";
import { tokenIdQuerySchema } from "../schemas/auth-requests.js";

export interface AuthSessionRouteDeps {
  readonly auth: AuthApi;
}

export function authSessionRoutes(deps: AuthSessionRouteDeps): readonly RouteEntry[] {
  return [
    listSessionsRoute(deps),
    revokeOtherSessionsRoute(deps),
    listTokensRoute(deps),
    createTokenRoute(deps),
    revokeTokenRoute(deps),
  ];
}

function tokenNotFound(): HttpProblem {
  return new HttpProblem(
    { status: 404, code: "not-found", title: "Not found" },
    "No personal access token matches this id",
  );
}

function listSessionsRoute(deps: AuthSessionRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "getAuthSessions",
    method: "get",
    path: "/auth/sessions",
    responses: { 200: z.array(AuthSessionSchema) },
    handler: async ({ principal }) => {
      const listings = await deps.auth.listSessions(principal);
      return { status: 200, body: listings.map((listing) => sessionView(listing)) };
    },
  });
}

function revokeOtherSessionsRoute(deps: AuthSessionRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "deleteAuthSessions",
    method: "delete",
    path: "/auth/sessions",
    responses: { 204: null },
    handler: async ({ principal }) => {
      await deps.auth.revokeOtherSessions(principal);
      return { status: 204 };
    },
  });
}

function listTokensRoute(deps: AuthSessionRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "getAuthTokens",
    method: "get",
    path: "/auth/tokens",
    responses: { 200: z.array(AuthPersonalTokenSchema) },
    handler: async ({ principal }) => {
      const records = await deps.auth.listTokens(principal);
      return { status: 200, body: records.map((record) => tokenView(record)) };
    },
  });
}

function createTokenRoute(deps: AuthSessionRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthTokens",
    method: "post",
    path: "/auth/tokens",
    body: AuthPersonalTokenRequestSchema,
    responses: { 201: AuthPersonalTokenCreatedSchema },
    handler: async ({ body, principal }) => {
      const created = await deps.auth.createToken(principal, {
        name: body.name,
        scopes: body.scopes,
        expiresInDays: body.expiresInDays,
      });
      return { status: 201, body: createdTokenView(created) };
    },
  });
}

function revokeTokenRoute(deps: AuthSessionRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "deleteAuthTokens",
    method: "delete",
    path: "/auth/tokens",
    query: tokenIdQuerySchema,
    responses: { 204: null },
    handler: async ({ query, principal }) => {
      const revoked = await deps.auth.revokeToken(principal, query.id);
      if (!revoked) throw tokenNotFound();
      return { status: 204 };
    },
  });
}
