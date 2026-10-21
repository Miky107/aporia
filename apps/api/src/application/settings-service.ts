import type { ProviderAuthMethod } from "@aporia/core/generated";
import { invalid, notFound } from "../domain/errors.js";
import type {
  CredentialVault,
  ProviderCredential,
  StoredCredential,
} from "../ports/credential-vault.js";
import type { RateLimitStore } from "../ports/rate-limit.js";
import type { Clock } from "../ports/runtime.js";
import type { UrlPolicy } from "../ports/url-policy.js";
import type { ConnectionProber, TestStatus } from "./byok/connection-test.js";
import {
  connectionView,
  connectionViews,
  findCredential,
  type ProviderConnectionView,
} from "./byok/connection-view.js";
import type {
  OAuthAuthorization,
  OAuthBinding,
  OAuthSubject,
  ProviderOAuthFlow,
} from "./byok/oauth-flow.js";
import { byokProvider, normalizeProviderId, type ByokProvider } from "./byok/providers.js";
import {
  mergePicks,
  pickViolations,
  type TierPicks,
  type TierSource,
} from "./byok/tier-options.js";

export type {
  ProviderCredential,
  ProviderConnectionView,
  OAuthAuthorization,
  OAuthBinding,
  TierPicks,
};

/** What a learner submits for a provider: a pasted key (none for a provider that runs without one) and an endpoint when the provider allows one. */
export interface ProviderSubmission {
  readonly provider: string;
  readonly apiKey?: string;
  readonly baseUrl?: string;
}

export interface ProviderTestView {
  readonly provider: string;
  readonly status: TestStatus;
  readonly model: string;
  readonly validatedAt: string;
}

export type ProviderTestOutcome =
  | { readonly kind: "rate_limited"; readonly retryAfterMs: number }
  | { readonly kind: "done"; readonly result: ProviderTestView };

export type ProviderOAuthOutcome =
  | { readonly kind: "connected"; readonly connection: ProviderConnectionView }
  | { readonly kind: "invalid_state" }
  | { readonly kind: "exchange_failed" };

export interface SettingsService {
  /** Stores a bring-your-own-key credential after its endpoint passed the SSRF policy. */
  storeProviderCredential(ownerId: string, submission: ProviderSubmission): Promise<void>;
  listProviderConnections(ownerId: string): Promise<readonly ProviderConnectionView[]>;
  deleteProviderConnection(ownerId: string, provider: string): Promise<void>;
  setProviderModels(
    ownerId: string,
    provider: string,
    picks: TierPicks,
  ): Promise<ProviderConnectionView>;
  /** One minimal real call with the stored key; the verdict is recorded on the connection. Rate-limited per learner. */
  testProviderConnection(ownerId: string, provider: string): Promise<ProviderTestOutcome>;
  /** Starts a sign-in with a provider that has an oauth block; the learner is sent to its authorize URL. */
  startProviderOAuth(binding: OAuthBinding, provider: string): OAuthAuthorization;
  completeProviderOAuth(
    binding: OAuthBinding,
    provider: string,
    code: string,
    state: string,
  ): Promise<ProviderOAuthOutcome>;
}

export interface SettingsDeps {
  readonly vault: CredentialVault;
  readonly urls: UrlPolicy;
  readonly source: TierSource;
  readonly prober: ConnectionProber;
  readonly limiter: RateLimitStore;
  /** policies.yaml `runtime.byok`: connection tests per learner. */
  readonly limits: { readonly testPerMinute: number; readonly testPerHour: number };
  readonly clock: Clock;
  readonly oauth: ProviderOAuthFlow;
  /** APORIA_DESKTOP: this is the learner's own machine, so desktop providers run and loopback endpoints are allowed. */
  readonly desktop: boolean;
  /** Called after every change to a learner's connections, so their cached runtime is rebuilt. */
  readonly changed: (ownerId: string) => void;
}

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1"]);

function knownProvider(id: string): ByokProvider {
  const provider = byokProvider(id);
  if (provider === undefined) throw notFound("provider connection");
  return provider;
}

/** A provider this deployment runs: `desktop` providers on the learner's machine, `server` providers on the hosted API. */
function usableProvider(deps: SettingsDeps, id: string): ByokProvider {
  const provider = byokProvider(id);
  if (provider === undefined) throw invalid(`unknown provider ${id}`);
  const where = deps.desktop ? "desktop" : "server";
  if (!provider.runtime.includes(where)) {
    throw invalid(`${provider.id} is not available on this deployment`);
  }
  return provider;
}

/** A provider the learner can sign in to here: usable on this deployment and declaring an oauth block. */
function signInSubject(deps: SettingsDeps, id: string): OAuthSubject {
  const provider = usableProvider(deps, id);
  const oauth = provider.auth.find((a) => a.method === "oauth_pkce")?.oauth;
  if (oauth === undefined) throw invalid(`${provider.id} has no sign-in`);
  return { providerId: provider.id, oauth };
}

/** Stored ids that mean the same provider as `id` other than `id` itself (a legacy `custom` row, for instance). */
const aliasesOf = (credentials: readonly StoredCredential[], id: string): readonly string[] =>
  credentials
    .map((c) => c.provider)
    .filter((stored) => stored !== id && normalizeProviderId(stored) === id);

async function requireCredential(
  deps: SettingsDeps,
  ownerId: string,
  provider: string,
): Promise<StoredCredential> {
  const credential = findCredential(await deps.vault.list(ownerId), provider);
  if (credential === undefined) throw notFound("provider connection");
  return credential;
}

async function requireView(
  deps: SettingsDeps,
  ownerId: string,
  provider: string,
): Promise<ProviderConnectionView> {
  const view = connectionView(deps.source, await requireCredential(deps, ownerId, provider));
  if (view === undefined) throw notFound("provider connection");
  return view;
}

/** The endpoint to store for a submission: only what the provider's baseUrl mode lets the learner set. */
function storedBaseUrl(provider: ByokProvider, given: string | undefined): string | undefined {
  switch (provider.baseUrl.mode) {
    case "none":
      if (given !== undefined) throw invalid(`${provider.id} takes no baseUrl`);
      return undefined;
    case "fixed":
      if (given !== undefined && given !== provider.baseUrl.value) {
        throw invalid(`${provider.id} has a fixed baseUrl`);
      }
      return undefined;
    case "required":
      if (given === undefined) throw invalid(`${provider.id} needs a baseUrl`);
      return given;
    case "preset-editable":
      return given;
  }
}

/** Plain http to this machine: the one endpoint the SSRF policy does not judge. */
function isLoopbackHttp(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "http:" &&
      LOOPBACK_HOSTS.has(parsed.hostname) &&
      parsed.username === "" &&
      parsed.password === ""
    );
  } catch {
    return false;
  }
}

/** The SSRF policy judges a learner's endpoint, except loopback http on the desktop for a provider that runs there. */
function baseUrlViolations(
  deps: SettingsDeps,
  provider: ByokProvider,
  url: string,
): Promise<readonly string[]> {
  const localRuntime = deps.desktop && provider.runtime.includes("desktop") && isLoopbackHttp(url);
  return localRuntime ? Promise.resolve([]) : deps.urls.violations(url);
}

/** How a pasted submission is stored: a key on a provider that takes one, or no key on a provider that runs without one. */
function pastedAuth(
  provider: ByokProvider,
  apiKey: string | undefined,
): { auth: ProviderAuthMethod; apiKey: string } {
  const methods = provider.auth.map((a) => a.method);
  if (apiKey !== undefined && apiKey !== "") {
    if (!methods.includes("api_key")) throw invalid(`${provider.id} does not take a pasted key`);
    return { auth: "api_key", apiKey };
  }
  if (methods.includes("none")) return { auth: "none", apiKey: "" };
  throw invalid(`${provider.id} needs an apiKey`);
}

/** Writes the credential under the provider's id, drops legacy alias rows for it, and rebuilds the learner's runtime. */
async function saveCredential(
  deps: SettingsDeps,
  ownerId: string,
  credential: ProviderCredential,
): Promise<void> {
  const legacy = aliasesOf(await deps.vault.list(ownerId), credential.provider);
  await deps.vault.put(ownerId, credential);
  await Promise.all(legacy.map((stored) => deps.vault.remove(ownerId, stored)));
  deps.changed(ownerId);
}

async function store(
  deps: SettingsDeps,
  ownerId: string,
  submission: ProviderSubmission,
): Promise<void> {
  const provider = usableProvider(deps, submission.provider);
  const baseUrl = storedBaseUrl(provider, submission.baseUrl);
  if (baseUrl !== undefined) {
    const violations = await baseUrlViolations(deps, provider, baseUrl);
    if (violations.length > 0) throw invalid(`baseUrl refused: ${violations.join(", ")}`);
  }
  const { auth, apiKey } = pastedAuth(provider, submission.apiKey);
  await saveCredential(deps, ownerId, { provider: provider.id, apiKey, baseUrl, auth });
}

async function remove(deps: SettingsDeps, ownerId: string, provider: string): Promise<void> {
  const id = knownProvider(provider).id;
  const stored = [id, ...aliasesOf(await deps.vault.list(ownerId), id)];
  const removed = await Promise.all(stored.map((row) => deps.vault.remove(ownerId, row)));
  deps.changed(ownerId);
  if (!removed.includes(true)) throw notFound("provider connection");
}

async function setModels(
  deps: SettingsDeps,
  ownerId: string,
  provider: string,
  picks: TierPicks,
): Promise<ProviderConnectionView> {
  const known = knownProvider(provider);
  const credential = await requireCredential(deps, ownerId, known.id);
  const violations = pickViolations(deps.source, known, picks);
  if (violations.length > 0) throw invalid(violations.join("; "));
  await deps.vault.update(ownerId, credential.provider, {
    models: mergePicks(credential.models, picks),
  });
  deps.changed(ownerId);
  return requireView(deps, ownerId, known.id);
}

/** Both buckets are taken, so a denied minute still counts against the hour. */
async function retryAfter(deps: SettingsDeps, ownerId: string): Promise<number | undefined> {
  const nowMs = deps.clock.now().getTime();
  const { testPerMinute, testPerHour } = deps.limits;
  const decisions = await Promise.all([
    deps.limiter.take(
      `byok-test:minute:${ownerId}`,
      { capacity: testPerMinute, refillPerSecond: testPerMinute / 60 },
      nowMs,
    ),
    deps.limiter.take(
      `byok-test:hour:${ownerId}`,
      { capacity: testPerHour, refillPerSecond: testPerHour / 3600 },
      nowMs,
    ),
  ]);
  const denied = decisions.flatMap((decision) => (decision.allowed ? [] : [decision.retryAfterMs]));
  return denied.length === 0 ? undefined : Math.max(...denied);
}

async function test(
  deps: SettingsDeps,
  ownerId: string,
  provider: string,
): Promise<ProviderTestOutcome> {
  const known = knownProvider(provider);
  const credential = await requireCredential(deps, ownerId, known.id);
  if (known.adapter === undefined) throw invalid(`${known.id} has no text models to test`);
  const retryAfterMs = await retryAfter(deps, ownerId);
  if (retryAfterMs !== undefined) return { kind: "rate_limited", retryAfterMs };
  const verdict = await deps.prober.probe(credential);
  if (verdict === undefined)
    throw invalid(`${known.id} has no model to test; choose one per tier first`);
  const validatedAt = deps.clock.now();
  await deps.vault.update(ownerId, credential.provider, { status: verdict.status, validatedAt });
  deps.changed(ownerId);
  return {
    kind: "done",
    result: { provider: known.id, ...verdict, validatedAt: validatedAt.toISOString() },
  };
}

async function completeOAuth(
  deps: SettingsDeps,
  binding: OAuthBinding,
  providerId: string,
  callback: { readonly code: string; readonly state: string },
): Promise<ProviderOAuthOutcome> {
  const subject = signInSubject(deps, providerId);
  const exchanged = await deps.oauth.exchange(
    binding,
    subject.providerId,
    callback.code,
    callback.state,
  );
  if (!exchanged.ok) return { kind: exchanged.reason };
  await saveCredential(deps, binding.userId, {
    provider: subject.providerId,
    apiKey: exchanged.key,
    baseUrl: undefined,
    auth: "oauth_pkce",
  });
  return {
    kind: "connected",
    connection: await requireView(deps, binding.userId, subject.providerId),
  };
}

/** BYOK connections (ADR-012): store, list without keys, choose models per tier, test, delete, and provider sign-in. */
export function createSettingsService(deps: SettingsDeps): SettingsService {
  return {
    storeProviderCredential: (ownerId, submission) => store(deps, ownerId, submission),
    listProviderConnections: async (ownerId) =>
      connectionViews(deps.source, await deps.vault.list(ownerId)),
    deleteProviderConnection: (ownerId, provider) => remove(deps, ownerId, provider),
    setProviderModels: (ownerId, provider, picks) => setModels(deps, ownerId, provider, picks),
    testProviderConnection: (ownerId, provider) => test(deps, ownerId, provider),
    startProviderOAuth: (binding, provider) =>
      deps.oauth.start(binding, signInSubject(deps, provider)),
    completeProviderOAuth: (binding, provider, code, state) =>
      completeOAuth(deps, binding, provider, { code, state }),
  };
}
