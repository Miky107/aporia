/* eslint-disable max-lines-per-function -- one container-backed suite; the cases share its setup */
import { randomBytes, randomUUID } from "node:crypto";
import { providerCredentials } from "@aporia/db";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ProviderCredential } from "../../ports/credential-vault.js";
import type { Keyring } from "../crypto/keyring.js";
import {
  createDbCredentialVault,
  NOT_CONFIGURED_MESSAGE,
  openCredential,
  rewrapCredentials,
} from "./credential-vault.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

const K1 = randomBytes(32);
const K2 = randomBytes(32);
const K3 = randomBytes(32);
const ring1: Keyring = { activeKeyId: "k1", keys: new Map([["k1", K1]]) };
const ring2: Keyring = {
  activeKeyId: "k2",
  keys: new Map([
    ["k1", K1],
    ["k2", K2],
  ]),
};
const ring3: Keyring = { activeKeyId: "k3", keys: new Map([["k3", K3]]) };

const credential = (apiKey: string): ProviderCredential => ({
  provider: "openai",
  apiKey,
  baseUrl: "https://api.example.test/v1",
  auth: "api_key",
});

describe.skipIf(!isDockerAvailable())(
  `credential vault (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let database: TestDatabase;

    beforeAll(async () => {
      database = await startTestDatabase();
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    /** The superuser connection sees every row, so it can inspect the stored ciphertext directly. */
    const rowsFor = (userId: string) =>
      database.admin.db
        .select({
          id: providerCredentials.id,
          encryptedKey: providerCredentials.encryptedKey,
          lastValidatedAt: providerCredentials.lastValidatedAt,
        })
        .from(providerCredentials)
        .where(
          and(eq(providerCredentials.userId, userId), eq(providerCredentials.provider, "openai")),
        );

    /** Drizzle wraps driver errors, so the PostgreSQL message sits on `cause`. */
    const failureText = async (action: Promise<unknown>): Promise<string> => {
      try {
        await action;
        return "";
      } catch (error) {
        return error instanceof Error ? `${error.message} ${String(error.cause)}` : String(error);
      }
    };

    const removeRowsOf = async (userId: string): Promise<void> => {
      await database.admin.db
        .delete(providerCredentials)
        .where(eq(providerCredentials.userId, userId));
    };

    it(
      "stores a credential and reads it back for its owner",
      async () => {
        const owner = randomUUID();
        const vault = createDbCredentialVault(database.app.db, ring1);
        await vault.put(owner, credential("sk-test-read-back-0001"));
        expect(await openCredential(database.app.db, ring1, owner, "openai")).toEqual(
          credential("sk-test-read-back-0001"),
        );
      },
      TEST_TIMEOUT,
    );

    it(
      "keeps only ciphertext in the table",
      async () => {
        const owner = randomUUID();
        await createDbCredentialVault(database.app.db, ring1).put(
          owner,
          credential("sk-test-cipher-0001"),
        );
        const [row] = await rowsFor(owner);
        expect(row?.encryptedKey.startsWith("v1.k1.")).toBe(true);
        expect(row?.encryptedKey).not.toContain("sk-test-cipher-0001");
        expect(row?.encryptedKey).not.toContain("api.example.test");
      },
      TEST_TIMEOUT,
    );

    it(
      "overwrites the stored key in place and clears the validation marker",
      async () => {
        const owner = randomUUID();
        const vault = createDbCredentialVault(database.app.db, ring1);
        await vault.put(owner, credential("sk-test-overwrite-0001"));
        await database.admin.db
          .update(providerCredentials)
          .set({ lastValidatedAt: new Date() })
          .where(eq(providerCredentials.userId, owner));
        await vault.put(owner, credential("sk-test-overwrite-0002"));
        const rows = await rowsFor(owner);
        expect(rows).toHaveLength(1);
        expect(rows[0]?.lastValidatedAt).toBeNull();
        expect((await openCredential(database.app.db, ring1, owner, "openai"))?.apiKey).toBe(
          "sk-test-overwrite-0002",
        );
      },
      TEST_TIMEOUT,
    );

    it(
      "serializes concurrent puts for one owner and provider into a single row",
      async () => {
        const owner = randomUUID();
        const vault = createDbCredentialVault(database.app.db, ring1);
        await Promise.all(
          [1, 2, 3].map((n) => vault.put(owner, credential(`sk-test-race-000${String(n)}`))),
        );
        expect(await rowsFor(owner)).toHaveLength(1);
      },
      TEST_TIMEOUT,
    );

    it(
      "isolates owners with row-level security",
      async () => {
        const ownerA = randomUUID();
        const ownerB = randomUUID();
        const vault = createDbCredentialVault(database.app.db, ring1);
        await vault.put(ownerA, credential("sk-test-owner-a-0001"));
        await vault.put(ownerB, credential("sk-test-owner-b-0001"));
        expect(await openCredential(database.app.db, ring1, ownerA, "openai")).toMatchObject({
          apiKey: "sk-test-owner-a-0001",
        });
        const crossWrite = database.app.db.transaction(async (tx) => {
          await tx.execute(sql`SELECT set_config('app.user_id', ${ownerA}, true)`);
          await tx
            .insert(providerCredentials)
            .values({ userId: ownerB, provider: "openai", encryptedKey: "v1.k1.x.y.z" });
        });
        expect(await failureText(crossWrite)).toMatch(/row-level security/);
        await removeRowsOf(ownerB);
      },
      TEST_TIMEOUT,
    );

    it(
      "refuses a ciphertext that was moved to another owner's row",
      async () => {
        const ownerA = randomUUID();
        const ownerB = randomUUID();
        const vault = createDbCredentialVault(database.app.db, ring1);
        await vault.put(ownerA, credential("sk-test-move-a-0001"));
        await vault.put(ownerB, credential("sk-test-move-b-0001"));
        const [rowA] = await rowsFor(ownerA);
        try {
          await database.admin.db
            .update(providerCredentials)
            .set({ encryptedKey: rowA?.encryptedKey ?? "" })
            .where(eq(providerCredentials.userId, ownerB));
          await expect(openCredential(database.app.db, ring1, ownerB, "openai")).rejects.toThrow(
            /failed authentication/,
          );
        } finally {
          await removeRowsOf(ownerB);
        }
      },
      TEST_TIMEOUT,
    );

    it(
      "rewraps sealed rows under the active key, and a second run changes nothing",
      async () => {
        const owner = randomUUID();
        await createDbCredentialVault(database.app.db, ring1).put(
          owner,
          credential("sk-test-rewrap-0001"),
        );
        const first = await rewrapCredentials(database.admin.db, ring2);
        expect(first.rewrapped).toBeGreaterThanOrEqual(1);
        const [row] = await rowsFor(owner);
        expect(row?.encryptedKey.startsWith("v1.k2.")).toBe(true);
        expect(await openCredential(database.app.db, ring2, owner, "openai")).toEqual(
          credential("sk-test-rewrap-0001"),
        );
        expect((await rewrapCredentials(database.admin.db, ring2)).rewrapped).toBe(0);
      },
      TEST_TIMEOUT,
    );

    it(
      "lists, updates and removes a credential, keeping its settings across a new key and a rewrap",
      async () => {
        const owner = randomUUID();
        const vault = createDbCredentialVault(database.app.db, ring1);
        await vault.put(owner, credential("sk-test-settings-0001"));
        const validatedAt = new Date("2026-10-21T10:00:00.000Z");
        const models = { economy: "gpt-5-mini" };
        expect(await vault.update(owner, "openai", { status: "ok", validatedAt, models })).toBe(
          true,
        );
        await vault.put(owner, credential("sk-test-settings-0002"));
        await vault.update(owner, "openai", { status: "ok", validatedAt });
        await rewrapCredentials(database.admin.db, ring2);
        const [stored] = await createDbCredentialVault(database.app.db, ring2).list(owner);
        expect(stored).toMatchObject({
          provider: "openai",
          apiKey: "sk-test-settings-0002",
          auth: "api_key",
          status: "ok",
          models,
          validatedAt,
        });
        const rotated = createDbCredentialVault(database.app.db, ring2);
        expect(await rotated.remove(owner, "openai")).toBe(true);
        expect(await rotated.remove(owner, "openai")).toBe(false);
        expect(await rotated.update(owner, "openai", { status: "ok" })).toBe(false);
        expect(await rotated.list(owner)).toEqual([]);
      },
      TEST_TIMEOUT,
    );

    it(
      "refuses to run as the application role, which cannot see other accounts",
      async () => {
        await expect(rewrapCredentials(database.app.db, ring2)).rejects.toThrow(
          /BYPASSRLS or superuser/,
        );
      },
      TEST_TIMEOUT,
    );

    it(
      "stops when a row is sealed under a key that is missing from the ring",
      async () => {
        const owner = randomUUID();
        await createDbCredentialVault(database.app.db, ring3).put(
          owner,
          credential("sk-test-missing-0001"),
        );
        try {
          await expect(rewrapCredentials(database.admin.db, ring2)).rejects.toThrow(
            /not in the keyring/,
          );
        } finally {
          await removeRowsOf(owner);
        }
      },
      TEST_TIMEOUT,
    );

    it(
      "refuses to store when the vault has no keyring, and stores nothing",
      async () => {
        const owner = randomUUID();
        const vault = createDbCredentialVault(database.app.db, undefined);
        await expect(vault.put(owner, credential("sk-test-unconfigured-0001"))).rejects.toThrow(
          NOT_CONFIGURED_MESSAGE,
        );
        expect(await rowsFor(owner)).toHaveLength(0);
      },
      TEST_TIMEOUT,
    );
  },
);
