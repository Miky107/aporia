// Shapes come from the generated OpenAPI types (contracts/openapi.yaml -> packages/core/generated); type-only import.
// Which fields a provider takes comes from the generated provider registry, through ./providers.
import type { components, operations, RegisteredProviderId } from "@aporia/core/generated";

import { apiFetch } from "../session/api/apiRuntime";
import { ApiError, readProblem } from "../session/api/http";
import type { FetchLike } from "../session/api/http";
import { acceptsKey, endpointField } from "./providers";

export { ApiError };

export type ProviderConnection = components["schemas"]["ProviderConnection"];
export type ProviderTestResult = components["schemas"]["ProviderTestResult"];
export type ProviderOAuthAuthorization = components["schemas"]["ProviderOAuthAuthorization"];
export type ProviderOAuthCallback = components["schemas"]["ProviderOAuthCallback"];
export type ProviderModels = components["schemas"]["ProviderModels"];
export type TierChoice = components["schemas"]["ProviderTierChoice"];
/** Registry ids only: the legacy alias `custom` the server still accepts on write is never sent. */
export type ProviderId = RegisteredProviderId;
export type ModelTier = keyof ProviderConnection["tiers"];
export type ConnectionStatus = ProviderConnection["status"];
export type AuthMethod = ProviderConnection["auth"]["method"];

/** A connection the learner adds. A pasted key goes to the server once and is never read back. */
export interface NewCredential {
  readonly provider: ProviderId;
  /** Absent (or ignored) for providers that take no key. */
  readonly apiKey?: string;
  /** Sent only where the registry lets the learner choose the endpoint. */
  readonly baseUrl?: string;
}

type StoreBody = Omit<
  operations["putSettingsProviders"]["requestBody"]["content"]["application/json"],
  "provider"
> & { readonly provider: ProviderId };

interface Call {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below /settings/providers. */
  readonly path: string;
  readonly body?: unknown;
}

const ROOT = "/settings/providers";

/** apiFetch adds the runtime's credentials. Error messages name the path only, never a body. */
async function send(call: Call, fetchImpl: FetchLike): Promise<Response> {
  const path = ROOT + call.path;
  const init: RequestInit =
    call.body === undefined
      ? { method: call.method, headers: { accept: "application/json" } }
      : {
          method: call.method,
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(call.body),
        };
  const response = await apiFetch(fetchImpl, path, init);
  if (!response.ok) {
    throw new ApiError(response.status, path, await readProblem(response));
  }
  return response;
}

/** The server owns the contract and there is no runtime schema for it, so the body is trusted to match T. */
async function json<T>(call: Call, fetchImpl: FetchLike): Promise<T> {
  const data: unknown = await (await send(call, fetchImpl)).json();
  return data as T;
}

const at = (provider: ProviderId): string => `/${encodeURIComponent(provider)}`;

export async function listConnections(
  fetchImpl: FetchLike = fetch,
): Promise<readonly ProviderConnection[]> {
  const list = await json<components["schemas"]["ProviderConnectionList"]>(
    { method: "GET", path: "" },
    fetchImpl,
  );
  return list.items;
}

/**
 * The PUT body: a key only for providers whose registry entry takes one (api_key), and an endpoint only where the
 * learner's choice counts (preset-editable or required) and one was given. none and fixed endpoints send nothing.
 */
export function credentialBody(input: NewCredential): StoreBody {
  const apiKey = acceptsKey(input.provider) ? input.apiKey : undefined;
  const baseUrl = input.baseUrl ?? "";
  const sendsEndpoint = endpointField(input.provider) !== "none" && baseUrl !== "";
  return {
    provider: input.provider,
    ...(apiKey === undefined ? {} : { apiKey }),
    ...(sendsEndpoint ? { baseUrl } : {}),
  };
}

export async function storeCredential(
  input: NewCredential,
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  await send({ method: "PUT", path: "", body: credentialBody(input) }, fetchImpl);
}

export async function deleteConnection(
  provider: ProviderId,
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  await send({ method: "DELETE", path: at(provider) }, fetchImpl);
}

export function setModels(
  provider: ProviderId,
  models: ProviderModels,
  fetchImpl: FetchLike = fetch,
): Promise<ProviderConnection> {
  return json({ method: "PUT", path: `${at(provider)}/models`, body: models }, fetchImpl);
}

/** One minimal real call with the stored key. The server limits how often a learner may run it (429 + Retry-After). */
export function testConnection(
  provider: ProviderId,
  fetchImpl: FetchLike = fetch,
): Promise<ProviderTestResult> {
  return json({ method: "POST", path: `${at(provider)}/test` }, fetchImpl);
}

/** Starts OAuth PKCE for a provider that offers it: the server keeps the verifier and answers with where to go. */
export function startProviderOAuth(
  provider: ProviderId,
  fetchImpl: FetchLike = fetch,
): Promise<ProviderOAuthAuthorization> {
  return json({ method: "POST", path: `${at(provider)}/oauth/start` }, fetchImpl);
}

/** Finishes OAuth PKCE: the server exchanges the code and stores what it issues. 422 means a stale state. */
export function completeProviderOAuth(
  provider: ProviderId,
  callback: ProviderOAuthCallback,
  fetchImpl: FetchLike = fetch,
): Promise<ProviderConnection> {
  const body: ProviderOAuthCallback = { code: callback.code, state: callback.state };
  return json({ method: "POST", path: `${at(provider)}/oauth/callback`, body }, fetchImpl);
}

/**
 * Saves the fallback order (first tried first). Not in contracts/openapi.yaml yet: the route is assumed, and a 404 or
 * 405 means this API keeps its default order, which the caller tells apart with isUnsupported.
 */
export async function saveProviderOrder(
  providers: readonly ProviderId[],
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  await send({ method: "PUT", path: "/order", body: { providers } }, fetchImpl);
}

/** Whether an error says the API has no such route (yet), rather than that the request failed. */
export function isUnsupported(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 405);
}
