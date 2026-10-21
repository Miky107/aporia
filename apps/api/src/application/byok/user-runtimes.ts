import { createHash } from "node:crypto";
import type { ModelRuntime } from "@aporia/model-runtime";
import type { CredentialVault, StoredCredential } from "../../ports/credential-vault.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";
import type { ByokRouting, UserRuntime } from "./byok-runtime.js";
import type { TierSource } from "./tier-options.js";
import { buildUserCatalog, routesOf, type UserCatalog, type UserRoute } from "./user-catalog.js";

/** Owners whose credentials and runtimes stay in memory; the least recently stored is dropped beyond these. */
const MAX_CACHED_OWNERS = 1000;
const MAX_CACHED_RUNTIMES = 500;

export interface UserRuntimesDeps {
  readonly vault: CredentialVault;
  readonly source: TierSource;
  /** Builds a runtime over a learner's catalog (providers resolve keys through `catalog.secrets`). */
  readonly build: (catalog: UserCatalog) => ModelRuntime;
  readonly clock: Clock;
  readonly logger: Logger;
  /** How long a listed credential set is reused before the vault is read again (policies.yaml `byok.credentialCacheMs`). */
  readonly cacheMs: number;
  readonly cloudFallback: boolean;
  readonly owner: () => string | undefined;
}

/** The routing the BYOK decorator reads, plus `invalidate` for the settings service after every change. */
export interface UserRuntimes extends ByokRouting {
  invalidate(ownerId: string): void;
}

interface CachedCredentials {
  readonly credentials: readonly StoredCredential[];
  readonly expiresAtMs: number;
}

interface CachedRuntime {
  readonly fingerprint: string;
  readonly user: UserRuntime;
}

function remember<V>(cache: Map<string, V>, key: string, value: V, max: number): void {
  cache.delete(key);
  cache.set(key, value);
  const oldest = cache.keys().next();
  if (cache.size > max && oldest.done !== true) cache.delete(oldest.value);
}

/** Changes whenever anything a runtime is built from changes: key, endpoint, status or models. */
function fingerprintOf(routes: readonly UserRoute[]): string {
  const parts = routes.map((route) => [
    route.provider.id,
    route.credential.apiKey,
    route.credential.baseUrl ?? "",
    route.credential.status,
    route.models,
  ]);
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/**
 * Per-learner runtimes, built on demand from the vault and reused while the learner's connections stay the same. A
 * learner with no text connection resolves to undefined (Cloud). When the vault cannot be read or the runtime cannot
 * be built, the learner gets an empty runtime: the task finds no route and fails rather than reaching Cloud keys.
 */
export function createUserRuntimes(deps: UserRuntimesDeps): UserRuntimes {
  const credentials = new Map<string, CachedCredentials>();
  const runtimes = new Map<string, CachedRuntime>();
  const toUser = (catalog: UserCatalog): UserRuntime => ({
    runtime: deps.build(catalog),
    providerOf: catalog.providerOf,
    keys: catalog.keys,
  });
  let empty: UserRuntime | undefined;
  const emptyUser = (): UserRuntime => (empty ??= toUser(buildUserCatalog(deps.source, [])));

  const listCached = async (ownerId: string): Promise<readonly StoredCredential[]> => {
    const nowMs = deps.clock.now().getTime();
    const hit = credentials.get(ownerId);
    if (hit !== undefined && hit.expiresAtMs > nowMs) return hit.credentials;
    const listed = await deps.vault.list(ownerId);
    remember(
      credentials,
      ownerId,
      { credentials: listed, expiresAtMs: nowMs + deps.cacheMs },
      MAX_CACHED_OWNERS,
    );
    return listed;
  };

  const userFor = (ownerId: string, routes: readonly UserRoute[]): UserRuntime => {
    const fingerprint = fingerprintOf(routes);
    const cached = runtimes.get(ownerId);
    if (cached?.fingerprint === fingerprint) return cached.user;
    const user = toUser(buildUserCatalog(deps.source, routes));
    remember(runtimes, ownerId, { fingerprint, user }, MAX_CACHED_RUNTIMES);
    return user;
  };

  const resolve = async (ownerId: string): Promise<UserRuntime | undefined> => {
    try {
      const routes = routesOf(deps.source, await listCached(ownerId));
      return routes.length === 0 ? undefined : userFor(ownerId, routes);
    } catch (error) {
      deps.logger.error(
        { err: error instanceof Error ? error.name : "unknown" },
        "byok runtime unavailable",
      );
      return emptyUser();
    }
  };

  const invalidate = (ownerId: string): void => {
    credentials.delete(ownerId);
  };

  return {
    resolve,
    invalidate,
    flag: async (ownerId, provider, status) => {
      await deps.vault.update(ownerId, provider, { status, validatedAt: deps.clock.now() });
      invalidate(ownerId);
    },
    cloudFallback: deps.cloudFallback,
    owner: deps.owner,
  };
}
