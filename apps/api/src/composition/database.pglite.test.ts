// Desktop boot on PGlite (ADR-046): the real composition root over a data dir in a temp directory. A thread and a moment
// written before a restart are read back after it, a second open of the same dir is refused, and shutdown closes the
// database. The restart reuses the vault key, so the stored goal decrypts on the second boot.
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SessionEventDraft } from "@aporia/tutor";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { LOCAL_USER_EMAIL, LOCAL_USER_ID } from "../application/auth/local-user.js";
import { createVaultFieldCipher } from "../infrastructure/crypto/field-cipher.js";
import { buildKeyring } from "../infrastructure/crypto/keyring.js";
import { createDbPersistence } from "../infrastructure/db/index.js";
import { seedLocalUser } from "../infrastructure/db/local-user.js";
import { DataDirLockedError } from "../infrastructure/process/data-dir-lock.js";
import { createTestApp, type TestApp } from "../test-support/app.js";
import { sendJson, type JsonCall } from "../test-support/http.js";
import { openDatabase, type OpenedDatabase } from "./database.js";

const TIMEOUT = 120_000;
const TOKEN = "b".repeat(40);
const LOCAL_HOST = "127.0.0.1:8787";
const KEY_ID = "k1";
const KEY = Buffer.alloc(32, 7);
const GOAL = "Entender la derivada de un producto";
const MOMENT = "Fig. 1";

/** The sidecar's environment: the names apps/desktop/src-tauri passes (see sidecar.rs). */
const desktopEnv = (dir: string): Record<string, string> => ({
  APORIA_RUNTIME: "desktop",
  APORIA_PERSISTENCE: "pglite",
  APORIA_DATA_DIR: dir,
  APORIA_LOOPBACK_TOKEN: TOKEN,
  APORIA_HOST: "127.0.0.1",
  APORIA_PORT: "8787",
  APORIA_VAULT_KEYS: `${KEY_ID}:${KEY.toString("base64")}`,
});

/** The same keyring the root builds from APORIA_VAULT_KEYS, so this test reads what the root wrote. */
const CIPHER = createVaultFieldCipher(buildKeyring(new Map([[KEY_ID, KEY]]), KEY_ID));

const local = (call: Omit<JsonCall, "headers">): JsonCall => ({
  token: TOKEN,
  ...call,
  headers: { host: LOCAL_HOST },
});

interface Boot {
  readonly test: TestApp;
  readonly opened: OpenedDatabase;
}

let dir: string;
let booted: Boot | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aporia-boot-"));
});

afterEach(async () => {
  if (booted !== undefined) await stop(booted);
  booted = undefined;
  rmSync(dir, { recursive: true, force: true });
});

/** Opens the data dir the way main does, seeds the local account, and composes the root over that driver. */
async function boot(): Promise<Boot> {
  const opened = await openDatabase({ APORIA_PERSISTENCE: "pglite", APORIA_DATA_DIR: dir });
  if (opened === undefined) throw new Error("expected a PGlite database");
  await seedLocalUser(opened.driver.orm, new Date());
  const test = createTestApp({ env: desktopEnv(dir), database: opened.driver });
  booted = { test, opened };
  return booted;
}

/** Shutdown closes the PGlite driver through persistence; the lock is released after the root has drained. */
async function stop(running: Boot): Promise<void> {
  await running.test.root.shutdown();
  running.opened.unlock();
  if (booted === running) booted = undefined;
}

const draft = (event: string, data: Record<string, unknown>): SessionEventDraft =>
  ({ event, data }) as unknown as SessionEventDraft;

/** A write-side view of the same database, with the vault cipher the root uses. */
function persistenceOver(opened: OpenedDatabase) {
  return createDbPersistence({
    driver: opened.driver,
    cipher: CIPHER,
    clock: { now: () => new Date() },
    logger: silentLogger,
    newId: randomUUID,
  });
}

describe("desktop boot on PGlite", () => {
  it(
    "migrates an empty data dir and serves /health and the local account",
    async () => {
      const running = await boot();

      const health = await sendJson(running.test.app, {
        method: "GET",
        path: "/health",
        anonymous: true,
        headers: { host: LOCAL_HOST },
      });
      expect(health.body).toEqual({ ok: true, runtime: "desktop", persistence: "pglite" });

      const me = await sendJson(running.test.app, local({ method: "GET", path: "/v1/auth/me" }));
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ id: LOCAL_USER_ID, email: LOCAL_USER_EMAIL });
    },
    TIMEOUT,
  );

  it(
    "keeps a thread, its goal and a moment across a restart",
    async () => {
      const first = await boot();
      const created = await sendJson(
        first.test.app,
        local({ method: "POST", path: "/v1/threads", body: { goal: GOAL, lang: "es" } }),
      );
      expect(created.status).toBe(201);
      const threadId = (created.body as { id: string }).id;

      const writer = persistenceOver(first.opened);
      const session = await writer.sessions.start(LOCAL_USER_ID, threadId);
      await writer.events.append(session.id, draft("moment.created", { title: MOMENT }));
      await stop(first);

      const second = await boot();
      const thread = await sendJson(
        second.test.app,
        local({ method: "GET", path: `/v1/threads/${threadId}` }),
      );
      expect(thread.status).toBe(200);
      expect(thread.body).toMatchObject({ id: threadId, lang: "es" });

      // The wire view omits the goal; the store decrypts it with the same vault key the first boot sealed it with.
      const reader = persistenceOver(second.opened);
      expect(await reader.threads.findById(LOCAL_USER_ID, threadId)).toMatchObject({ goal: GOAL });
      // A client reads its session before it streams. That read fills the in-process owner directory the event log needs.
      expect(await reader.sessions.findById(LOCAL_USER_ID, session.id)).toMatchObject({
        id: session.id,
      });
      const events = await reader.events.after(session.id, -1, 100);
      expect(events.map((event) => event.event)).toEqual(["moment.created"]);
    },
    TIMEOUT,
  );
});

describe("desktop boot lifecycle on PGlite", () => {
  it(
    "refuses a second open of the same data dir while the first is running",
    async () => {
      const first = await boot();
      const second = openDatabase({ APORIA_PERSISTENCE: "pglite", APORIA_DATA_DIR: dir });
      await expect(second).rejects.toBeInstanceOf(DataDirLockedError);
      await expect(second).rejects.toMatchObject({ ownerPid: process.pid });
      await stop(first);
    },
    TIMEOUT,
  );

  it(
    "closes the PGlite driver on shutdown",
    async () => {
      const running = await boot();
      await stop(running);
      await expect(running.opened.driver.execute("select 1")).rejects.toThrow();
    },
    TIMEOUT,
  );
});
