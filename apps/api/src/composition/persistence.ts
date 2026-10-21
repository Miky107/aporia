import { createPostgresDriver, noopCipher, type DbDriver, type FieldCipher } from "@aporia/db";
import { DEFAULT_TENANT_ID } from "../application/auth/shared.js";
import type { AppConfig } from "../config.js";
import { createAuthStore } from "../infrastructure/db/auth-store.js";
import { createDbCredentialVault } from "../infrastructure/db/credential-vault.js";
import { createVaultFieldCipher } from "../infrastructure/crypto/field-cipher.js";
import {
  type Keyring,
  type PlaintextFallbackSettings,
  resolveDbCipherChoice,
  resolveMemoryKeyring,
  type VaultKeySettings,
} from "../infrastructure/crypto/keyring.js";
import { createDbJobStore } from "../infrastructure/db/job-store.js";
import { createDbErasureStore } from "../infrastructure/db/erasure-store.js";
import { createDbMaterialsStore } from "../infrastructure/db/materials-store.js";
import { createDbRetentionStore } from "../infrastructure/db/retention-store.js";
import { createDbPersistence } from "../infrastructure/db/index.js";
import { createMemoryMaterialsStore } from "../infrastructure/memory/materials-store.js";
import { createMemoryAuthStore } from "../infrastructure/memory/auth-store.js";
import { createMemoryCredentialVault } from "../infrastructure/memory/credential-vault.js";
import { createMemoryErasureStore } from "../infrastructure/memory/erasure-store.js";
import { createMemoryJobStore } from "../infrastructure/memory/job-store.js";
import { createMemoryPersistence } from "../infrastructure/memory/index.js";
import { createMemoryRateLimitStore } from "../infrastructure/rate-limit/memory-store.js";
import { createPostgresRateLimitStore } from "../infrastructure/rate-limit/postgres-store.js";
import type { AuthStore } from "../ports/auth-store.js";
import type { CredentialVault } from "../ports/credential-vault.js";
import type { ErasureStore } from "../ports/erasure-store.js";
import type { JobStore } from "../ports/job-store.js";
import type { Logger } from "../ports/observability.js";
import type { MaterialsStore } from "../ports/materials-store.js";
import type { Persistence } from "../ports/persistence.js";
import type { RateLimitStore } from "../ports/rate-limit.js";
import type { RetentionStore } from "../ports/retention.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";

export interface PersistenceDeps {
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  /** A driver opened before composition (PGlite, see composition/database.ts). Postgres needs none: it opens here. */
  readonly database?: DbDriver | undefined;
}

export interface Storage {
  readonly persistence: Persistence;
  /** Accounts, sessions and tokens. The db variant shares the driver of `persistence`, so closing one closes both. */
  readonly auth: AuthStore;
  /** Background jobs. The db variant shares the same driver as `persistence` and `auth`. */
  readonly jobs: JobStore;
  /** BYOK provider keys, sealed before they reach any store. Postgres when persistence is db, process memory otherwise. */
  readonly vault: CredentialVault;
  /** Request rate-limit buckets. Postgres when persistence is db, so API instances share one budget; process memory otherwise. */
  readonly rateLimit: RateLimitStore;
  /** Erasure tombstones (security.erasures). The db variant shares the driver; memory keeps them in process. */
  readonly erasures: ErasureStore;
  /** Study materials and their chunks (ADR-042). Same backend as `persistence`. */
  readonly materials: MaterialsStore;
  /** Cross-owner retention for the scheduled purge (db and pglite only). Undefined in memory mode, where no purge runs. */
  readonly retention?: RetentionStore;
  /** True when the stores survive a restart (db, pglite). Memory stores are process-local. */
  readonly durable: boolean;
}

/**
 * Selects the storage backend by `APORIA_PERSISTENCE`. The db and pglite paths share one driver between the domain
 * store, the auth store and the job store. A persistence override (tests) keeps the in-memory auth and job stores.
 */
export function createStorage(
  config: Pick<AppConfig, "APORIA_PERSISTENCE" | "DATABASE_URL"> &
    VaultKeySettings &
    Partial<PlaintextFallbackSettings>,
  deps: PersistenceDeps,
  override?: Persistence,
): Storage {
  if (override !== undefined) return memoryStorage(config, deps, override);
  const memory = (): Storage => memoryStorage(config, deps, createMemoryPersistence(deps));
  if (config.APORIA_PERSISTENCE === "memory") return memory();
  if (config.APORIA_PERSISTENCE === "db" && config.DATABASE_URL === undefined) return memory();
  // Resolved before any pool opens: a missing vault key stops startup here instead of surfacing on the first write.
  const { keyring, cipher } = dbCipher(config, deps.logger);
  return dbStorage(sharedDriver(config, deps), { keyring, cipher }, deps);
}

/**
 * The driver the durable stores share. PGlite must arrive opened: its driver is async and needs the data-dir lock first.
 * Postgres opens a pool from DATABASE_URL here, which is synchronous.
 */
function sharedDriver(
  config: Pick<AppConfig, "APORIA_PERSISTENCE" | "DATABASE_URL">,
  deps: PersistenceDeps,
): DbDriver {
  if (deps.database !== undefined) return deps.database;
  if (config.APORIA_PERSISTENCE === "pglite") {
    throw new Error("APORIA_PERSISTENCE=pglite needs an opened PGlite driver (see openDatabase)");
  }
  if (config.DATABASE_URL === undefined)
    throw new Error("APORIA_PERSISTENCE=db requires DATABASE_URL");
  return createPostgresDriver({ url: config.DATABASE_URL });
}

interface DbCipher {
  readonly keyring: Keyring | undefined;
  readonly cipher: FieldCipher;
}

/** The vault-keyed cipher, or the plaintext one only under the explicit development fallback (logged at error level). */
function dbCipher(
  config: VaultKeySettings & Partial<PlaintextFallbackSettings>,
  logger: Logger,
): DbCipher {
  const choice = resolveDbCipherChoice({ NODE_ENV: "production", ...config }, logger);
  if (choice.kind === "plaintext-dev") return { keyring: undefined, cipher: noopCipher };
  return { keyring: choice.keyring, cipher: createVaultFieldCipher(choice.keyring) };
}

/** Every durable store over one driver. Stores take `driver.orm`; only the job store needs the driver for LISTEN. */
function dbStorage(driver: DbDriver, secrets: DbCipher, deps: PersistenceDeps): Storage {
  const { keyring, cipher } = secrets;
  const db = driver.orm;
  return {
    persistence: createDbPersistence({
      driver,
      cipher,
      clock: deps.clock,
      logger: deps.logger,
      newId: () => deps.ids.next(),
    }),
    auth: createAuthStore(db),
    jobs: createDbJobStore(driver),
    vault: createDbCredentialVault(db, keyring),
    rateLimit: createPostgresRateLimitStore(db),
    erasures: createDbErasureStore(db, cipher),
    materials: createDbMaterialsStore(db),
    retention: createDbRetentionStore(db),
    durable: true,
  };
}

/** Process-local stores around the given domain store. The auth store is shared with the erasure store, so both see one account set. */
function memoryStorage(
  config: VaultKeySettings,
  deps: PersistenceDeps,
  persistence: Persistence,
): Storage {
  const auth = createMemoryAuthStore({ tenantId: DEFAULT_TENANT_ID });
  return {
    persistence,
    auth,
    jobs: createMemoryJobStore(),
    vault: createMemoryCredentialVault(resolveMemoryKeyring(config, deps.logger)),
    rateLimit: createMemoryRateLimitStore(),
    erasures: createMemoryErasureStore({ persistence, auth }),
    materials: createMemoryMaterialsStore(),
    durable: false,
  };
}

export function createPersistence(
  config: Pick<AppConfig, "APORIA_PERSISTENCE" | "DATABASE_URL">,
  deps: PersistenceDeps,
): Persistence {
  return createStorage(config, deps).persistence;
}
