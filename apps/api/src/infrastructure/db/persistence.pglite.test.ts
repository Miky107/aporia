// Repository checks on PGlite, the desktop database (ADR-046). The domain store, the materials store and the credential
// vault run over one PGlite driver, as the composition builds them, with no Docker. The PostgreSQL suites
// (persistence.db.test.ts, materials-store.db.test.ts, credential-vault.db.test.ts) still need a container.
//
// Limit: the advisory transaction locks are run on PGlite's single connection. That shows the statements execute there;
// it does not show that a second transaction waits, because PGlite has no second connection to wait on.
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyMigrations,
  authUsers,
  createPgliteDriver,
  firstFailure,
  learners,
  type DbDriver,
} from "@aporia/db";
import type { SessionEventDraft } from "@aporia/tutor";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { LOCAL_USER_ID } from "../../application/auth/local-user.js";
import { createVaultFieldCipher } from "../crypto/field-cipher.js";
import { buildKeyring, type Keyring } from "../crypto/keyring.js";
import { createDbCredentialVault } from "./credential-vault.js";
import { createDbPersistence } from "./index.js";
import { seedLocalUser } from "./local-user.js";
import { createDbMaterialsStore } from "./materials-store.js";
import type { NewMaterial } from "../../ports/materials-store.js";

const GOAL = "Entender la regla de la cadena";
const KEY_ID = "k1";
const KEY = Buffer.alloc(32, 9);
const KEYRING: Keyring = buildKeyring(new Map([[KEY_ID, KEY]]), KEY_ID);
/** The closure publisher's advisory lock key (closure-publisher.ts). */
const CLOSURE_LOCK_KEY = 7_310_001;
/** Opening PGlite and applying the migrations takes seconds under a loaded suite, more than the 5 s default. */
const TIMEOUT = 120_000;

const draft = (event: string, data: Record<string, unknown>): SessionEventDraft =>
  ({ event, data }) as unknown as SessionEventDraft;

let dir: string;
let driver: DbDriver | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aporia-repo-"));
});

afterEach(async () => {
  await driver?.close();
  driver = undefined;
  rmSync(dir, { recursive: true, force: true });
});

/** Opens PGlite under the data dir and applies the packaged migrations, as composition/database.ts does at boot. */
async function openDriver(): Promise<DbDriver> {
  const opened = await createPgliteDriver({ dataDir: join(dir, "db") });
  const failed = firstFailure(await applyMigrations(opened));
  if (failed !== undefined) {
    await opened.close();
    throw new Error(`migration ${failed.tag} failed: ${failed.failure?.message ?? failed.status}`);
  }
  return opened;
}

async function openWithLocalUser(): Promise<DbDriver> {
  const opened = await openDriver();
  await seedLocalUser(opened.orm, new Date());
  return opened;
}

/** A second learner, to check that owner scope hides one learner's rows from another. */
async function seedOtherLearner(db: DbDriver): Promise<string> {
  const id = randomUUID();
  const now = new Date();
  await db.orm.insert(authUsers).values({
    id,
    email: `${id}@aporia.invalid`,
    displayName: "Other",
    verifiedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  await db.orm.insert(learners).values({ id, userId: id });
  return id;
}

function persistenceOver(db: DbDriver) {
  return createDbPersistence({
    driver: db,
    cipher: createVaultFieldCipher(KEYRING),
    clock: { now: () => new Date() },
    logger: silentLogger,
    newId: randomUUID,
  });
}

function materialFor(ownerId: string): NewMaterial {
  return {
    id: randomUUID(),
    ownerId,
    title: "Apuntes de cálculo",
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 120,
    sha256: randomUUID().replaceAll("-", "").padEnd(64, "0"),
    blobKey: `blob/${randomUUID()}`,
    createdAt: new Date().toISOString(),
  };
}

describe("domain persistence on PGlite", () => {
  it(
    "reads back a thread, a session and its events through the owner",
    async () => {
      driver = await openWithLocalUser();
      const persistence = persistenceOver(driver);

      const thread = await persistence.threads.create({
        ownerId: LOCAL_USER_ID,
        goal: GOAL,
        lang: "es",
      });
      expect(thread).toMatchObject({
        ownerId: LOCAL_USER_ID,
        goal: GOAL,
        lang: "es",
        mode: "learn",
        state: "active",
      });
      const session = await persistence.sessions.start(LOCAL_USER_ID, thread.id);
      await persistence.events.append(session.id, draft("moment.created", { title: "Fig. 1" }));
      await persistence.events.append(session.id, draft("turn.completed", {}));

      expect((await persistence.threads.listByOwner(LOCAL_USER_ID)).map((t) => t.id)).toContain(
        thread.id,
      );
      const events = await persistence.events.after(session.id, -1, 100);
      expect(events.map((event) => event.event)).toEqual(["moment.created", "turn.completed"]);
      expect(events.map((event) => event.data.seq)).toEqual([0, 1]);
    },
    TIMEOUT,
  );

  it(
    "keeps the rows when the database is closed and opened again",
    async () => {
      const before = await openWithLocalUser();
      const writer = persistenceOver(before);
      const thread = await writer.threads.create({
        ownerId: LOCAL_USER_ID,
        goal: GOAL,
        lang: "es",
      });
      const session = await writer.sessions.start(LOCAL_USER_ID, thread.id);
      await writer.events.append(session.id, draft("moment.created", { title: "Fig. 1" }));
      await before.close();
      driver = undefined;

      driver = await openDriver();
      const after = persistenceOver(driver);
      // A read through the owner fills the in-process directory the event log needs, as a client's first read does.
      expect(await after.threads.findById(LOCAL_USER_ID, thread.id)).toMatchObject({ goal: GOAL });
      expect(await after.sessions.findById(LOCAL_USER_ID, session.id)).toMatchObject({
        id: session.id,
      });
      expect((await after.events.after(session.id, -1, 100)).map((event) => event.event)).toEqual([
        "moment.created",
      ]);
    },
    TIMEOUT,
  );
});

describe("materials on PGlite", () => {
  it(
    "moves a material through queued, processing and ready, and no-ops on a foreign owner",
    async () => {
      driver = await openWithLocalUser();
      const other = await seedOtherLearner(driver);
      const store = createDbMaterialsStore(driver.orm);
      const record = materialFor(LOCAL_USER_ID);

      const created = await store.createOrFind(record);
      expect(created.created).toBe(true);
      expect(await store.markProcessing(LOCAL_USER_ID, record.id)).toBe(true);
      expect(await store.markProcessing(LOCAL_USER_ID, record.id)).toBe(false);

      // The UPDATE ... RETURNING count is read with rowCountOf: a foreign owner matches no row and changes nothing.
      await store.complete(other, record.id, { summary: "intruso", outline: [], chunks: [] });
      expect(await store.get(LOCAL_USER_ID, record.id)).toMatchObject({ status: "processing" });

      await store.complete(LOCAL_USER_ID, record.id, {
        summary: "resumen",
        outline: [],
        chunks: [],
      });
      expect(await store.get(LOCAL_USER_ID, record.id)).toMatchObject({
        status: "ready",
        summary: "resumen",
      });
    },
    TIMEOUT,
  );
});

describe("credentials and advisory locks on PGlite", () => {
  it(
    "seals a provider key, opens it again, and replaces it through the advisory lock",
    async () => {
      driver = await openWithLocalUser();
      const vault = createDbCredentialVault(driver.orm, KEYRING);

      await vault.put(LOCAL_USER_ID, {
        provider: "openai",
        apiKey: "sk-pglite-first",
        baseUrl: undefined,
      });
      await vault.put(LOCAL_USER_ID, {
        provider: "openai",
        apiKey: "sk-pglite-second",
        baseUrl: undefined,
      });

      const stored = await vault.list(LOCAL_USER_ID);
      expect(stored.map((credential) => credential.provider)).toEqual(["openai"]);
      expect(stored[0]?.apiKey).toBe("sk-pglite-second");
    },
    TIMEOUT,
  );

  it(
    "runs the closure publisher's advisory transaction lock on PGlite",
    async () => {
      driver = await openWithLocalUser();
      await driver.transactionScript(async (run) => {
        await run.rows(`SELECT pg_advisory_xact_lock($1)`, [CLOSURE_LOCK_KEY]);
      });
      await expect(
        driver.transactionScript(async (run) => {
          await run.rows(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [
            "provider-credential:x:openai",
          ]);
          return "locked";
        }),
      ).resolves.toBe("locked");
    },
    TIMEOUT,
  );
});
