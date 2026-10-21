import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ZERO_USAGE, type LedgerEntry, type ResponseKey } from "@aporia/model-runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { modelStoresIn } from "../../composition/model-runtime.js";
import { createJsonlLedger } from "./jsonl-ledger.js";
import { createJsonlResponseCache } from "./jsonl-response-cache.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aporia-model-store-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const entry = (
  invocationId: string,
  sessionId: string,
  costMicroUsd: number,
  attemptN = 1,
): LedgerEntry => ({
  invocationId,
  sessionId,
  attemptN,
  modelId: "m",
  usage: ZERO_USAGE,
  costMicroUsd,
});

const key = (over: Partial<ResponseKey> = {}): ResponseKey => ({
  taskId: "material.outline",
  promptVersion: 1,
  templateHash: "a".repeat(64),
  requestHash: "b".repeat(64),
  model: "m1",
  deterministic: true,
  ...over,
});

const response = { output: { headings: ["x"] }, events: [{ type: "text" as const, text: "x" }] };

describe("JSONL spend ledger", () => {
  it("keeps per-session totals across a restart, including a replaced row", async () => {
    const path = join(dir, "ledger.jsonl");
    const first = createJsonlLedger(path);
    await first.record(entry("i1", "a", 10));
    await first.record(entry("i2", "b", 7));
    await first.record(entry("i1", "a", 4));

    const restarted = createJsonlLedger(path);
    expect(await restarted.spentMicroUsd("a")).toBe(4);
    expect(await restarted.spentMicroUsd("b")).toBe(7);
    await restarted.record(entry("i3", "a", 1));
    expect(await restarted.spentMicroUsd("a")).toBe(5);
  });

  it("skips a corrupt line and keeps the valid ones", async () => {
    const path = join(dir, "ledger.jsonl");
    await writeFile(
      path,
      `${JSON.stringify(entry("i1", "a", 10))}\n{"torn": \n${JSON.stringify({ nope: true })}\n`,
    );
    expect(await createJsonlLedger(path).spentMicroUsd("a")).toBe(10);
  });

  it("counts zero-cost entries without failing", async () => {
    const path = join(dir, "ledger.jsonl");
    await createJsonlLedger(path).record(entry("i1", "a", 0));
    expect(await createJsonlLedger(path).spentMicroUsd("a")).toBe(0);
    expect(await readFile(path, "utf8")).toContain('"invocationId":"i1"');
  });
});

describe("JSONL response cache", () => {
  it("returns a deterministic response after a restart", async () => {
    const path = join(dir, "responses.jsonl");
    await createJsonlResponseCache(path).set(key(), response);
    expect(await createJsonlResponseCache(path).get(key())).toEqual(response);
  });

  it("separates entries by model, prompt version and request", async () => {
    const path = join(dir, "responses.jsonl");
    await createJsonlResponseCache(path).set(key(), response);
    const cache = createJsonlResponseCache(path);
    expect(await cache.get(key({ model: "m2" }))).toBeUndefined();
    expect(await cache.get(key({ promptVersion: 2 }))).toBeUndefined();
    expect(await cache.get(key({ requestHash: "c".repeat(64) }))).toBeUndefined();
  });

  it("never persists a sampled request", async () => {
    const path = join(dir, "responses.jsonl");
    await createJsonlResponseCache(path).set(key({ deterministic: false }), response);
    expect(await createJsonlResponseCache(path).get(key({ deterministic: false }))).toBeUndefined();
  });
});

describe("modelStoresIn", () => {
  it("keeps the memory defaults when there is no data dir", () => {
    expect(modelStoresIn(undefined)).toEqual({});
  });

  it("puts both stores under APORIA_DATA_DIR/cache", async () => {
    const stores = modelStoresIn(dir);
    await stores.ledger?.record(entry("i1", "a", 3));
    await stores.cache?.set(key(), response);
    expect(await readFile(join(dir, "cache", "ledger.jsonl"), "utf8")).toContain(
      '"costMicroUsd":3',
    );
    expect(await readFile(join(dir, "cache", "responses.jsonl"), "utf8")).toContain('"digest"');
  });
});
