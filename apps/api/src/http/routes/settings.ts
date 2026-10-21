import {
  ProviderConnectionListSchema,
  ProviderConnectionSchema,
  ProviderModelsSchema,
  ProviderOAuthAuthorizationSchema,
  ProviderOAuthCallbackSchema,
  ProviderTestResultSchema,
} from "@aporia/core/generated";
import type {
  OAuthBinding,
  ProviderOAuthOutcome,
  ProviderSubmission,
} from "../../application/settings-service.js";
import type { AppServices } from "../../application/services.js";
import type { Principal } from "../../ports/auth.js";
import { HttpProblem } from "../problem.js";
import { defineRoute, type RouteEntry, type RouteResult } from "../route.js";
import { providerBodySchema, providerParamsSchema } from "../schemas/requests.js";

type Settings = AppServices["settings"];

/** The provider whose sign-in the deprecated OpenRouter routes serve. */
const OPENROUTER = "openrouter";

function rateLimited(retryAfterMs: number): HttpProblem {
  return new HttpProblem(
    { status: 429, code: "rate-limited", title: "Too many requests" },
    "Too many connection tests; retry later",
    [],
    { "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) },
  );
}

const bindingOf = (principal: Principal): OAuthBinding => ({
  userId: principal.userId,
  sessionId: principal.credentialId,
});

function connectProblem(
  outcome: Exclude<ProviderOAuthOutcome, { readonly kind: "connected" }>,
): HttpProblem {
  if (outcome.kind === "invalid_state") {
    return new HttpProblem(
      { status: 422, code: "invalid-oauth-state", title: "Invalid or expired authorization" },
      "Start the sign-in again",
    );
  }
  return new HttpProblem(
    { status: 502, code: "oauth-exchange-failed", title: "The provider did not issue a key" },
    "The provider could not complete the sign-in; try again",
  );
}

/** The submission for a PUT: optional fields are left out, not passed as undefined. */
function submissionOf(body: {
  readonly provider: string;
  readonly apiKey?: string | undefined;
  readonly baseUrl?: string | undefined;
}): ProviderSubmission {
  return {
    provider: body.provider,
    ...(body.apiKey === undefined ? {} : { apiKey: body.apiKey }),
    ...(body.baseUrl === undefined ? {} : { baseUrl: body.baseUrl }),
  };
}

function startSignIn(settings: Settings, principal: Principal, provider: string): RouteResult {
  const authorization = settings.startProviderOAuth(bindingOf(principal), provider);
  return {
    status: 200,
    body: { ...authorization, expiresAt: authorization.expiresAt.toISOString() },
  };
}

async function completeSignIn(
  settings: Settings,
  principal: Principal,
  provider: string,
  callback: { readonly code: string; readonly state: string },
): Promise<RouteResult> {
  const outcome = await settings.completeProviderOAuth(
    bindingOf(principal),
    provider,
    callback.code,
    callback.state,
  );
  if (outcome.kind !== "connected") throw connectProblem(outcome);
  return { status: 200, body: outcome.connection };
}

function connectionRoutes(settings: Settings): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listProviderConnections",
      method: "get",
      path: "/settings/providers",
      responses: { 200: ProviderConnectionListSchema },
      handler: async ({ userId }) => ({
        status: 200,
        body: { items: await settings.listProviderConnections(userId) },
      }),
    }),
    defineRoute({
      operationId: "storeProviderCredential",
      method: "put",
      path: "/settings/providers",
      body: providerBodySchema,
      responses: { 204: null },
      handler: async ({ body, userId }) => {
        await settings.storeProviderCredential(userId, submissionOf(body));
        return { status: 204 };
      },
    }),
    defineRoute({
      operationId: "deleteProviderConnection",
      method: "delete",
      path: "/settings/providers/:provider",
      params: providerParamsSchema,
      responses: { 204: null },
      handler: async ({ params, userId }) => {
        await settings.deleteProviderConnection(userId, params.provider);
        return { status: 204 };
      },
    }),
    defineRoute({
      operationId: "setProviderModels",
      method: "put",
      path: "/settings/providers/:provider/models",
      params: providerParamsSchema,
      body: ProviderModelsSchema,
      responses: { 200: ProviderConnectionSchema },
      handler: async ({ params, body, userId }) => ({
        status: 200,
        body: await settings.setProviderModels(userId, params.provider, body),
      }),
    }),
    testConnectionRoute(settings),
  ];
}

function testConnectionRoute(settings: Settings): RouteEntry {
  return defineRoute({
    operationId: "testProviderConnection",
    method: "post",
    path: "/settings/providers/:provider/test",
    params: providerParamsSchema,
    responses: { 200: ProviderTestResultSchema },
    handler: async ({ params, userId }) => {
      const outcome = await settings.testProviderConnection(userId, params.provider);
      if (outcome.kind === "rate_limited") throw rateLimited(outcome.retryAfterMs);
      return { status: 200, body: outcome.result };
    },
  });
}

/** Provider sign-in (ADR-012): any provider whose registry entry offers oauth_pkce. */
function signInRoutes(settings: Settings): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "startProviderOAuth",
      method: "post",
      path: "/settings/providers/:provider/oauth/start",
      params: providerParamsSchema,
      responses: { 200: ProviderOAuthAuthorizationSchema },
      handler: ({ params, principal }) =>
        Promise.resolve(startSignIn(settings, principal, params.provider)),
    }),
    defineRoute({
      operationId: "completeProviderOAuth",
      method: "post",
      path: "/settings/providers/:provider/oauth/callback",
      params: providerParamsSchema,
      body: ProviderOAuthCallbackSchema,
      responses: { 200: ProviderConnectionSchema },
      handler: ({ params, principal, body }) =>
        completeSignIn(settings, principal, params.provider, body),
    }),
  ];
}

/** Deprecated: the OpenRouter sign-in before the generic `{provider}` routes. Same flow, same responses. */
function deprecatedOpenRouterRoutes(settings: Settings): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "startOpenRouterOAuth",
      method: "post",
      path: "/settings/providers/openrouter/oauth/start",
      responses: { 200: ProviderOAuthAuthorizationSchema },
      handler: ({ principal }) => Promise.resolve(startSignIn(settings, principal, OPENROUTER)),
    }),
    defineRoute({
      operationId: "completeOpenRouterOAuth",
      method: "post",
      path: "/settings/providers/openrouter/oauth/callback",
      body: ProviderOAuthCallbackSchema,
      responses: { 200: ProviderConnectionSchema },
      handler: ({ principal, body }) => completeSignIn(settings, principal, OPENROUTER, body),
    }),
  ];
}

/**
 * BYOK connections (ADR-012) and the provider sign-in that creates one. The deprecated OpenRouter literals are mounted
 * before the `{provider}` sign-in routes so their path is served by them; the generic handler answers it identically.
 */
export function settingsRoutes(services: Pick<AppServices, "settings">): readonly RouteEntry[] {
  const { settings } = services;
  return [
    ...connectionRoutes(settings),
    ...deprecatedOpenRouterRoutes(settings),
    ...signInRoutes(settings),
  ];
}
