import { afterEach, describe, expect, it } from "vitest";
import { encodeCursor } from "../../domain/cursor.js";
import { EXPORT_FORMAT, EXPORT_JOB_KIND, type ExportJobPayload } from "../../ports/export.js";
import type { Job } from "../../ports/jobs.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";
import {
  entryNamed,
  parseNdjson,
  readZip,
  type ZipEntryView,
} from "../../test-support/zip-reader.js";

const FOREIGN_LEARNER = "learner-2";
const WRONG_TOKEN = "w".repeat(43);
// "materials" (composeMaterials, ADR-042) and "notebook" (ADR-024) are registered by the composition and follow the default sections.
const DEFAULT_RECORD_SECTIONS = [
  "account",
  "threads",
  "sessions",
  "events",
  "moments",
  "learner-model",
  "graph",
  "consents",
  "materials",
  "notebook",
];
const ACCOUNT_FIELDS = ["createdAt", "displayName", "email", "emailVerified", "id", "tenantId"];
const SECRET_MARKERS = [
  "password",
  "tokenHash",
  "apiKey",
  "encryptedKey",
  "subject",
  "sessionToken",
];
const decoder = new TextDecoder();

interface Problem {
  readonly type?: string;
  readonly status?: number;
}

interface ManifestView {
  readonly format: string;
  readonly exportId: string;
  readonly sections: readonly {
    readonly name: string;
    readonly coverage: string;
    readonly count?: number;
  }[];
}

const apps: TestApp[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((testApp) => testApp.root.shutdown()));
});

function setup(): TestApp {
  const testApp = createTestApp();
  apps.push(testApp);
  return testApp;
}

async function ownerOf(testApp: TestApp, learner: string): Promise<string> {
  const principal = await testApp.root.auth.resolvePrincipal(await tokenFor(testApp.app, learner));
  if (principal === undefined)
    throw new Error(`the token of ${learner} did not resolve to a principal`);
  return principal.userId;
}

/** Runs the bundle job the way the worker would: the job row is built here, the handler does the rest. */
async function runBundle(
  testApp: TestApp,
  exportId: string,
  learner = OWNER_LEARNER,
): Promise<void> {
  const job: Job<ExportJobPayload> = {
    id: `job-${exportId}`,
    kind: EXPORT_JOB_KIND,
    ownerId: await ownerOf(testApp, learner),
    payload: { exportId },
    attempt: 1,
    status: "running",
    progress: null,
    resultRef: null,
  };
  await testApp.root.exports.bundleHandler(job, {
    signal: new AbortController().signal,
    progress: () => Promise.resolve(),
  });
}

async function requestExport(testApp: TestApp): Promise<string> {
  const res = await sendJson(testApp.app, { method: "POST", path: "/v1/me/export" });
  expect(res.status).toBe(202);
  return String(bodyOf(res)["id"]);
}

async function readyToken(testApp: TestApp, exportId: string): Promise<string> {
  const res = await sendJson(testApp.app, { method: "GET", path: `/v1/me/exports/${exportId}` });
  expect(res.status).toBe(200);
  const token = (bodyOf(res)["download"] as { readonly token?: string } | undefined)?.token;
  if (token === undefined) throw new Error("the ready export carries no download token");
  return token;
}

async function download(
  testApp: TestApp,
  exportId: string,
  token: string,
  learner = OWNER_LEARNER,
): Promise<Response> {
  const bearer = await tokenFor(testApp.app, learner);
  return testApp.app.request(`/v1/me/exports/${exportId}/download?token=${token}`, {
    headers: { authorization: `Bearer ${bearer}` },
  });
}

/** Requests, builds and downloads one export; returns the archive entries of the download. */
async function archiveOf(
  testApp: TestApp,
): Promise<{ readonly exportId: string; readonly entries: readonly ZipEntryView[] }> {
  const exportId = await requestExport(testApp);
  await runBundle(testApp, exportId);
  const token = await readyToken(testApp, exportId);
  const res = await download(testApp, exportId, token);
  expect(res.status).toBe(200);
  return { exportId, entries: readZip(new Uint8Array(await res.arrayBuffer())) };
}

describe("export routes: requests", () => {
  it("answers 202 with a queued export that carries no token", async () => {
    const testApp = setup();
    const res = await sendJson(testApp.app, { method: "POST", path: "/v1/me/export" });
    expect(res.status).toBe(202);
    expect(bodyOf(res)).toMatchObject({ status: "queued", format: EXPORT_FORMAT });
    expect(bodyOf(res)).not.toHaveProperty("download");
  });

  it("returns the same open export to a second request", async () => {
    const testApp = setup();
    const first = await requestExport(testApp);
    expect(await requestExport(testApp)).toBe(first);
    const status = await sendJson(testApp.app, { method: "GET", path: `/v1/me/exports/${first}` });
    expect(bodyOf(status)).toMatchObject({ id: first, status: "queued" });
    expect(bodyOf(status)).not.toHaveProperty("download");
  });

  it("answers 404 for an export id that does not exist", async () => {
    const testApp = setup();
    const res = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/me/exports/does-not-exist",
    });
    expect(res.status).toBe(404);
  });

  it("rejects a download token that is too short before the service runs", async () => {
    const testApp = setup();
    const exportId = await requestExport(testApp);
    const bearer = await tokenFor(testApp.app, OWNER_LEARNER);
    const res = await testApp.app.request(`/v1/me/exports/${exportId}/download?token=short`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
    expect(res.status).toBe(400);
  });
});

describe("export routes: download and contents", () => {
  it("streams the ZIP once with a single-use token, then answers 410", async () => {
    const testApp = setup();
    const exportId = await requestExport(testApp);
    await runBundle(testApp, exportId);
    const token = await readyToken(testApp, exportId);

    const res = await download(testApp, exportId, token);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toBe(
      `attachment; filename="aporia-export-${exportId}.zip"`,
    );
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const entries = readZip(new Uint8Array(await res.arrayBuffer()));
    expect(entries.map((entry) => entry.name)).toEqual([
      ...DEFAULT_RECORD_SECTIONS.map((name) => `${name}.ndjson`),
      "manifest.json",
    ]);
    expect(JSON.parse(decoder.decode(entryNamed(entries, "manifest.json").data))).toMatchObject({
      format: EXPORT_FORMAT,
      exportId,
    });

    const again = await download(testApp, exportId, token);
    expect(again.status).toBe(410);
    expect(((await again.json()) as Problem).type?.endsWith("export-gone")).toBe(true);
  });
});

describe("export routes: manifest and contents", () => {
  it("lists the coverage of every default section, with empty sections counted as zero", async () => {
    const { entries } = await archiveOf(setup());
    const manifest = JSON.parse(
      decoder.decode(entryNamed(entries, "manifest.json").data),
    ) as ManifestView;
    const withOriginals = DEFAULT_RECORD_SECTIONS.flatMap((name) =>
      name === "materials" ? [name, "materials-original"] : [name],
    );
    expect(manifest.sections.map((section) => section.name)).toEqual(withOriginals);
    expect(
      manifest.sections.find((section) => section.name === "materials-original"),
    ).toMatchObject({ coverage: "partial", count: 0 });
    expect(manifest.sections.find((section) => section.name === "learner-model")).toMatchObject({
      coverage: "not-included",
      count: 0,
    });
    expect(manifest.sections.find((section) => section.name === "account")).toMatchObject({
      coverage: "complete",
      count: 1,
    });
    expect(
      manifest.sections
        .filter((section) => section.name !== "account")
        .every((section) => section.count === 0),
    ).toBe(true);
  });

  it("writes the account section with profile fields only", async () => {
    const { entries } = await archiveOf(setup());
    const account = entryNamed(entries, "account.ndjson");
    const [record] = parseNdjson(account.data) as readonly Record<string, unknown>[];
    expect(Object.keys(record ?? {}).sort()).toEqual(ACCOUNT_FIELDS);
    const text = decoder.decode(account.data);
    for (const marker of SECRET_MARKERS) expect(text).not.toContain(marker);
  });
});

describe("export routes: access", () => {
  it("keeps a wrong token a 404 and does not spend the real one", async () => {
    const testApp = setup();
    const exportId = await requestExport(testApp);
    await runBundle(testApp, exportId);
    const token = await readyToken(testApp, exportId);
    const wrong = await download(testApp, exportId, WRONG_TOKEN);
    expect(wrong.status).toBe(404);
    expect(((await wrong.json()) as Problem).status).toBe(404);
    expect((await download(testApp, exportId, token)).status).toBe(200);
  });

  it("answers 404 to another learner for the export and for its download", async () => {
    const testApp = setup();
    const exportId = await requestExport(testApp);
    await runBundle(testApp, exportId);
    const token = await readyToken(testApp, exportId);
    const status = await sendJson(testApp.app, {
      method: "GET",
      path: `/v1/me/exports/${exportId}`,
      as: FOREIGN_LEARNER,
    });
    expect(status.status).toBe(404);
    expect((await download(testApp, exportId, token, FOREIGN_LEARNER)).status).toBe(404);
    expect((await download(testApp, exportId, token)).status).toBe(200);
  });
});

describe("export routes: list", () => {
  it("lists the caller's exports without a download token, and answers an empty page for another learner", async () => {
    const testApp = setup();
    const exportId = await requestExport(testApp);
    const own = await sendJson(testApp.app, { method: "GET", path: "/v1/me/exports" });
    expect(own.status).toBe(200);
    const items = bodyOf(own)["items"] as readonly Record<string, unknown>[];
    expect(items.map((item) => item["id"])).toEqual([exportId]);
    expect(items[0]).not.toHaveProperty("download");
    expect(bodyOf(own)["nextCursor"]).toBeNull();
    const foreign = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/me/exports",
      as: FOREIGN_LEARNER,
    });
    expect(bodyOf(foreign)).toEqual({ items: [], nextCursor: null });
  });

  it("refuses a bad limit and a cursor that names a non-uuid id", async () => {
    const testApp = setup();
    expect(
      (await sendJson(testApp.app, { method: "GET", path: "/v1/me/exports?limit=0" })).status,
    ).toBe(400);
    const nonUuid = encodeCursor({ createdAt: new Date(), id: "not-a-uuid" });
    expect(
      (await sendJson(testApp.app, { method: "GET", path: `/v1/me/exports?cursor=${nonUuid}` }))
        .status,
    ).toBe(422);
  });
});
