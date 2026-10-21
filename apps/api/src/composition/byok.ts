import { MODELS, PROFILES, PROVIDERS, RUNTIME_POLICY } from "@aporia/core/generated";
import {
  catalogFromGenerated,
  createModelRegistry,
  createModelRuntime,
  policyFromGenerated,
  type ModelProvider,
  type ModelRuntime,
} from "@aporia/model-runtime";
import { createAiSdkProviders } from "@aporia/model-runtime/aisdk";
import { createOtelRuntimeTracer } from "../adapters/otel/runtime-tracer.js";
import { OTEL_INSTRUMENTATION_NAME } from "../adapters/otel/tracer.js";
import { withByok } from "../application/byok/byok-runtime.js";
import { createConnectionProber, type ProvidersFor } from "../application/byok/connection-test.js";
import { createProviderOAuthFlow } from "../application/byok/oauth-flow.js";
import { currentOwner } from "../application/byok/owner-scope.js";
import { BYOK_PROVIDERS } from "../application/byok/providers.js";
import { redactingTracer } from "../application/byok/redact.js";
import type { TierSource } from "../application/byok/tier-options.js";
import type { UserCatalog } from "../application/byok/user-catalog.js";
import { createUserRuntimes } from "../application/byok/user-runtimes.js";
import { createSettingsService, type SettingsService } from "../application/settings-service.js";
import type { AppConfig } from "../config.js";
import { keyedRateLimitStore } from "../infrastructure/rate-limit/keyed-store.js";
import type { CredentialVault } from "../ports/credential-vault.js";
import type { Logger } from "../ports/observability.js";
import type { RateLimitStore } from "../ports/rate-limit.js";
import type { Clock } from "../ports/runtime.js";
import type { UrlPolicy } from "../ports/url-policy.js";

export interface ByokDeps {
  readonly storage: { readonly vault: CredentialVault; readonly rateLimit: RateLimitStore };
  readonly urls: UrlPolicy;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly overrides: {
    readonly runtime?: ModelRuntime | undefined;
    readonly providers?: ReadonlyMap<string, ModelProvider> | undefined;
    readonly oauthFetch?: typeof fetch | undefined;
  };
}

export interface ByokComposition {
  /** Routes each learner with a text connection through their own runtime; everyone else through `inner`. */
  wrap(inner: ModelRuntime): ModelRuntime;
  readonly settings: SettingsService;
}

/**
 * Tests that inject scripted providers get them under each BYOK id (or its adapter kind); tests that replace the whole
 * runtime get none, so no test reaches a provider. Production builds the aisdk adapters over the learner's catalog.
 */
function providersFor(overrides: ByokDeps["overrides"]): ProvidersFor {
  const scripted = overrides.providers;
  if (scripted !== undefined) {
    const entries = BYOK_PROVIDERS.flatMap((provider) => {
      const found =
        scripted.get(provider.id) ??
        (provider.adapter === undefined ? undefined : scripted.get(provider.adapter));
      return found === undefined ? [] : [[provider.id, found] as const];
    });
    return () => new Map(entries);
  }
  if (overrides.runtime !== undefined) return () => new Map();
  return (catalog) => createAiSdkProviders(catalog.catalog, { secrets: catalog.secrets });
}

function runtimeBuilder(
  config: AppConfig,
  providers: ProvidersFor,
): (catalog: UserCatalog) => ModelRuntime {
  const otel = config.OTEL_ENABLED ? createOtelRuntimeTracer(OTEL_INSTRUMENTATION_NAME) : undefined;
  return (catalog) => {
    const registry = createModelRegistry(catalog.catalog);
    if (!registry.ok) throw new Error(`invalid learner catalog: ${registry.error.join("; ")}`);
    return createModelRuntime({
      registry: registry.value,
      providers: providers(catalog),
      policy: policyFromGenerated(RUNTIME_POLICY),
      ...(otel === undefined ? {} : { tracer: redactingTracer(otel, catalog.keys) }),
    });
  };
}

/** Bring-your-own-key: per-learner runtimes from the vault, the settings service, and provider sign-in. */
export function composeByok(config: AppConfig, deps: ByokDeps): ByokComposition {
  const source: TierSource = {
    catalog: catalogFromGenerated(
      { models: MODELS, providers: PROVIDERS, profiles: PROFILES },
      { profile: config.APORIA_PROFILE },
    ),
    profile: config.APORIA_PROFILE,
  };
  const providers = providersFor(deps.overrides);
  const { byok } = RUNTIME_POLICY;
  const userRuntimes = createUserRuntimes({
    vault: deps.storage.vault,
    source,
    build: runtimeBuilder(config, providers),
    clock: deps.clock,
    logger: deps.logger,
    cacheMs: byok.credentialCacheMs,
    cloudFallback: byok.cloudFallback,
    owner: currentOwner,
  });
  const settings = createSettingsService({
    vault: deps.storage.vault,
    urls: deps.urls,
    source,
    prober: createConnectionProber({ source, providersFor: providers }),
    limiter: keyedRateLimitStore(deps.storage.rateLimit, config.rateLimitKeySecret),
    limits: { testPerMinute: byok.testPerMinute, testPerHour: byok.testPerHour },
    clock: deps.clock,
    oauth: createProviderOAuthFlow({
      callbackUrl: config.providerOAuthCallbackUrl,
      fetch: deps.overrides.oauthFetch ?? fetch,
      clock: deps.clock,
    }),
    desktop: config.runtime === "desktop",
    changed: (ownerId) => {
      userRuntimes.invalidate(ownerId);
    },
  });
  return { wrap: (inner) => withByok(inner, userRuntimes), settings };
}
