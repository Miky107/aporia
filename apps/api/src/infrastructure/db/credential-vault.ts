import { and, asc, eq, gt, sql } from "drizzle-orm";
import {
  providerCredentials,
  rowsOf,
  withUserScope,
  type AporiaDriverDb,
  type AporiaTx,
} from "@aporia/db";
import type {
  CredentialVault,
  ProviderCredential,
  StoredCredential,
  TierModels,
} from "../../ports/credential-vault.js";
import {
  openCredentialEnvelope,
  openCredentialRecord,
  sealCredential,
} from "../crypto/credential-seal.js";
import { parseEnvelope } from "../crypto/envelope.js";
import type { Keyring } from "../crypto/keyring.js";

/*
 * Provider credentials on PostgreSQL. Each row holds one sealed envelope (see ../crypto/envelope.ts). The table has no
 * unique key on (user_id, provider) and migrations are owned elsewhere, so a put serializes on a transaction-scoped
 * advisory lock before it selects, updates or inserts. Every statement runs inside an RLS-scoped transaction.
 */

type Tx = AporiaTx;

export const NOT_CONFIGURED_MESSAGE =
  "provider credentials cannot be stored: set APORIA_VAULT_KEYS or APORIA_VAULT_KEY_FILE";
const ACCOUNT_PAGE_SIZE = 100;
const CROSS_ACCOUNT_MESSAGE =
  "rewrapCredentials must run as a role with BYPASSRLS or superuser; the application role cannot see every account";

export interface RewrapReport {
  /** Accounts that were visited, including the ones with nothing to re-seal. */
  readonly accounts: number;
  /** Credential rows read. */
  readonly scanned: number;
  /** Rows re-sealed under the active key. A second run over the same data reports zero. */
  readonly rewrapped: number;
}

interface CredentialRow {
  readonly id: string;
  readonly provider: string;
  readonly encryptedKey: string;
}

// withUserScope runs work in one transaction under aporia_app with app.user_id set, so RLS applies on every driver.
function scoped<T>(db: AporiaDriverDb, userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return withUserScope(db, userId, work);
}

async function lockPair(tx: Tx, ownerId: string, provider: string): Promise<void> {
  const key = `provider-credential:${ownerId}:${provider}`;
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

/**
 * Seals the new key given the envelope it replaces (if any), so replacing a key keeps the user's tier choices.
 */
type Sealer = (previousEnvelope: string | undefined) => string;

/** A row sealed under a key that left the ring is still replaceable: the new key is the way out, without the old picks. */
function previousModels(
  keyring: Keyring,
  ownerId: string,
  provider: string,
  envelope: string,
): TierModels {
  try {
    return openCredentialRecord(keyring, ownerId, provider, envelope).meta.models;
  } catch {
    return {};
  }
}

async function upsertCredential(
  tx: Tx,
  ownerId: string,
  provider: string,
  seal: Sealer,
): Promise<void> {
  await lockPair(tx, ownerId, provider);
  const [existing] = await tx
    .select({ id: providerCredentials.id, encryptedKey: providerCredentials.encryptedKey })
    .from(providerCredentials)
    .where(and(eq(providerCredentials.userId, ownerId), eq(providerCredentials.provider, provider)))
    .limit(1)
    .for("update");
  if (existing === undefined) {
    await tx
      .insert(providerCredentials)
      .values({ userId: ownerId, provider, encryptedKey: seal(undefined) });
    return;
  }
  await tx
    .update(providerCredentials)
    .set({
      encryptedKey: seal(existing.encryptedKey),
      createdAt: sql`now()`,
      lastValidatedAt: null,
    })
    .where(eq(providerCredentials.id, existing.id));
}

interface StoredRow {
  readonly id: string;
  readonly provider: string;
  readonly encryptedKey: string;
  readonly createdAt: Date;
  readonly lastValidatedAt: Date | null;
}

const storedColumns = {
  id: providerCredentials.id,
  provider: providerCredentials.provider,
  encryptedKey: providerCredentials.encryptedKey,
  createdAt: providerCredentials.createdAt,
  lastValidatedAt: providerCredentials.lastValidatedAt,
};

function storedOf(keyring: Keyring, ownerId: string, row: StoredRow): StoredCredential {
  const opened = openCredentialRecord(keyring, ownerId, row.provider, row.encryptedKey);
  return {
    ...opened.credential,
    ...opened.meta,
    createdAt: row.createdAt,
    validatedAt: row.lastValidatedAt ?? undefined,
  };
}

async function listCredentials(
  db: AporiaDriverDb,
  keyring: Keyring,
  ownerId: string,
): Promise<StoredCredential[]> {
  const rows = await scoped(db, ownerId, (tx) =>
    tx
      .select(storedColumns)
      .from(providerCredentials)
      .where(eq(providerCredentials.userId, ownerId))
      .orderBy(asc(providerCredentials.provider)),
  );
  return rows.map((row) => storedOf(keyring, ownerId, row));
}

interface OwnerKeys {
  readonly keyring: Keyring;
  readonly ownerId: string;
}

async function updateCredential(
  db: AporiaDriverDb,
  { keyring, ownerId }: OwnerKeys,
  provider: string,
  change: Parameters<CredentialVault["update"]>[2],
): Promise<boolean> {
  return scoped(db, ownerId, async (tx) => {
    await lockPair(tx, ownerId, provider);
    const [row] = await tx
      .select(storedColumns)
      .from(providerCredentials)
      .where(
        and(eq(providerCredentials.userId, ownerId), eq(providerCredentials.provider, provider)),
      )
      .limit(1)
      .for("update");
    if (row === undefined) return false;
    const current = storedOf(keyring, ownerId, row);
    const meta = {
      status: change.status ?? current.status,
      models: change.models ?? current.models,
    };
    await tx
      .update(providerCredentials)
      .set({
        encryptedKey: sealCredential(keyring, ownerId, current, meta),
        ...(change.validatedAt === undefined ? {} : { lastValidatedAt: change.validatedAt }),
      })
      .where(eq(providerCredentials.id, row.id));
    return true;
  });
}

async function removeCredential(
  db: AporiaDriverDb,
  ownerId: string,
  provider: string,
): Promise<boolean> {
  const rows = await scoped(db, ownerId, (tx) =>
    tx
      .delete(providerCredentials)
      .where(
        and(eq(providerCredentials.userId, ownerId), eq(providerCredentials.provider, provider)),
      )
      .returning({ id: providerCredentials.id }),
  );
  return rows.length > 0;
}

/**
 * Stores credentials sealed under the keyring's active key. Without a keyring the vault refuses every put, so the API
 * can start in db mode before keys are provisioned; nothing is stored in clear in that case.
 */
export function createDbCredentialVault(
  db: AporiaDriverDb,
  keyring: Keyring | undefined,
): CredentialVault {
  const ring = (): Keyring => {
    if (keyring === undefined) throw new Error(NOT_CONFIGURED_MESSAGE);
    return keyring;
  };
  return {
    put: async (ownerId, credential) => {
      const keys = ring();
      const seal: Sealer = (previous) =>
        sealCredential(keys, ownerId, credential, {
          status: "untested",
          models:
            previous === undefined
              ? {}
              : previousModels(keys, ownerId, credential.provider, previous),
        });
      await scoped(db, ownerId, (tx) => upsertCredential(tx, ownerId, credential.provider, seal));
    },
    // Without a keyring nothing can have been stored, so listing is empty rather than an error.
    list: (ownerId) =>
      keyring === undefined ? Promise.resolve([]) : listCredentials(db, keyring, ownerId),
    update: async (ownerId, provider, change) =>
      updateCredential(db, { keyring: ring(), ownerId }, provider, change),
    remove: (ownerId, provider) => removeCredential(db, ownerId, provider),
  };
}

/**
 * Opens one stored credential for its owner. Used by server-side callers only; no HTTP route may return its result,
 * because the result carries the plaintext API key.
 */
export async function openCredential(
  db: AporiaDriverDb,
  keyring: Keyring,
  ownerId: string,
  provider: string,
): Promise<ProviderCredential | undefined> {
  const rows = await scoped(db, ownerId, (tx) =>
    tx
      .select({ encryptedKey: providerCredentials.encryptedKey })
      .from(providerCredentials)
      .where(
        and(eq(providerCredentials.userId, ownerId), eq(providerCredentials.provider, provider)),
      )
      .limit(1),
  );
  const row = rows[0];
  return row === undefined
    ? undefined
    : openCredentialEnvelope(keyring, ownerId, provider, row.encryptedKey);
}

/** Rotation needs to see every account. The application role is NOBYPASSRLS, so it would silently see nothing. */
async function assertCrossAccountRole(db: AporiaDriverDb): Promise<void> {
  const rows = rowsOf<{ privileged: boolean }>(
    await db.execute(
      sql`SELECT (rolbypassrls OR rolsuper) AS privileged FROM pg_roles WHERE rolname = current_user`,
    ),
  );
  if (rows[0]?.privileged !== true) throw new Error(CROSS_ACCOUNT_MESSAGE);
}

/** Re-seals one row when its envelope names another key. A key missing from the ring stops the run; nothing is guessed. */
async function rewrapRow(
  tx: Tx,
  keyring: Keyring,
  userId: string,
  row: CredentialRow,
): Promise<boolean> {
  const { keyId } = parseEnvelope(row.encryptedKey);
  if (keyId === keyring.activeKeyId) return false;
  if (!keyring.keys.has(keyId)) {
    throw new Error(
      `credential ${row.id} is sealed under key "${keyId}", which is not in the keyring; restore that key first`,
    );
  }
  const { credential, meta } = openCredentialRecord(
    keyring,
    userId,
    row.provider,
    row.encryptedKey,
  );
  const resealed = sealCredential(keyring, userId, credential, meta);
  await tx
    .update(providerCredentials)
    .set({ encryptedKey: resealed })
    .where(eq(providerCredentials.id, row.id));
  return true;
}

/** One account per transaction. FOR UPDATE keeps a concurrent put from being overwritten by stale ciphertext. */
async function rewrapAccount(
  db: AporiaDriverDb,
  keyring: Keyring,
  userId: string,
): Promise<Omit<RewrapReport, "accounts">> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: providerCredentials.id,
        provider: providerCredentials.provider,
        encryptedKey: providerCredentials.encryptedKey,
      })
      .from(providerCredentials)
      .where(eq(providerCredentials.userId, userId))
      .orderBy(asc(providerCredentials.id))
      .for("update");
    let rewrapped = 0;
    for (const row of rows) {
      if (await rewrapRow(tx, keyring, userId, row)) rewrapped += 1;
    }
    return { scanned: rows.length, rewrapped };
  });
}

async function accountPage(db: AporiaDriverDb, after: string | undefined): Promise<string[]> {
  const rows = await db
    .selectDistinct({ userId: providerCredentials.userId })
    .from(providerCredentials)
    .where(after === undefined ? undefined : gt(providerCredentials.userId, after))
    .orderBy(asc(providerCredentials.userId))
    .limit(ACCOUNT_PAGE_SIZE);
  return rows.map((row) => row.userId);
}

/**
 * Re-seals every credential whose envelope names a key other than the active one. Run it only from a maintenance
 * context that is not the application role. It is idempotent and resumable: an interrupted run continues by running again.
 */
export async function rewrapCredentials(
  db: AporiaDriverDb,
  keyring: Keyring,
): Promise<RewrapReport> {
  await assertCrossAccountRole(db);
  const totals = { accounts: 0, scanned: 0, rewrapped: 0 };
  let after: string | undefined;
  let page = await accountPage(db, after);
  while (page.length > 0) {
    for (const userId of page) {
      const step = await rewrapAccount(db, keyring, userId);
      totals.accounts += 1;
      totals.scanned += step.scanned;
      totals.rewrapped += step.rewrapped;
    }
    after = page[page.length - 1];
    page = await accountPage(db, after);
  }
  return totals;
}
