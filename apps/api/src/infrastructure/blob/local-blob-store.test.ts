import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { blobStoreContract, failingChunks } from "../../test-support/blob-store-contract.js";
import { createLocalBlobStore } from "./local-blob-store.js";

let root = "";

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "aporia-blob-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("blob store (local filesystem)", () => {
  blobStoreContract(() => createLocalBlobStore({ root: join(root, "objects") }));

  it("leaves no partial file in the root after a failed write", async () => {
    const store = createLocalBlobStore({ root: join(root, "objects") });
    await expect(store.put("object-d", failingChunks())).rejects.toThrow("source failed");
    expect(await readdir(join(root, "objects"))).toEqual([]);
  });
});
