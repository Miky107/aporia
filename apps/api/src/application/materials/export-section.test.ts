import { describe, expect, it } from "vitest";
import { oneChunk } from "../../application/export/one-chunk.js";
import { createBlobCipher } from "../../infrastructure/crypto/blob-cipher.js";
import { buildKeyring } from "../../infrastructure/crypto/keyring.js";
import { createMemoryBlobStore } from "../../infrastructure/memory/blob-store.js";
import type { BlobStore } from "../../ports/blob-store.js";
import type { FileSetSection, RecordSection } from "../../ports/export.js";
import type { MaterialRecord, MaterialsStore } from "../../ports/materials-store.js";
import { collectBytes } from "../../test-support/zip-reader.js";
import {
  createMaterialOriginalsSection,
  createMaterialsExportSection,
  EXPORT_MATERIAL_LIMIT,
} from "./export-section.js";
import { materialBlobKey } from "./intake.js";
import { originalAad, OriginalUnreadable } from "./originals.js";

const OWNER = "owner-a";
const OTHER = "owner-b";
const VAULT = buildKeyring(new Map([["k1", Buffer.alloc(32, 9)]]), "k1");
const originals = createBlobCipher(VAULT);
const decoder = new TextDecoder();

function recordOf(ownerId: string, id: string): MaterialRecord {
  return {
    id,
    ownerId,
    title: "Biology notes",
    kind: "markdown",
    origin: "url",
    originUrl: "https://example.org/biology",
    mime: "text/markdown",
    sizeBytes: 120,
    sha256: "e".repeat(64),
    blobKey: "blob-secret-key",
    status: "ready",
    failureCode: null,
    chunkCount: 7,
    summary: "A short summary.",
    outline: [{ title: "Cells", children: [] }],
    createdAt: "2026-10-20T00:00:00.000Z",
  };
}

function sectionOver(rows: readonly MaterialRecord[]) {
  const limits: { ownerId: string; limit: number }[] = [];
  const store: Pick<MaterialsStore, "list"> = {
    list: (ownerId, limit) => {
      limits.push({ ownerId, limit });
      return Promise.resolve(rows.filter((row) => row.ownerId === ownerId));
    },
  };
  return { section: createMaterialsExportSection({ store }), limits };
}

async function collect(
  section: RecordSection,
  ownerId: string,
  signal = new AbortController().signal,
) {
  const out: Record<string, unknown>[] = [];
  for await (const record of section.records({ ownerId, signal }))
    out.push(record as Record<string, unknown>);
  return out;
}

describe("createMaterialsExportSection", () => {
  it("declares a partial records section whose notes point to the original files", () => {
    const { section } = sectionOver([]);
    expect(section).toMatchObject({ kind: "records", name: "materials", coverage: "partial" });
    expect(section.notes).toContain("materials-original-<id>.bin");
    expect(section.notes).toContain("not exported");
  });

  it("exports metadata, summary and outline, and leaves out the blob key, hash and chunk count", async () => {
    const { section } = sectionOver([recordOf(OWNER, "material-1")]);
    const [record] = await collect(section, OWNER);
    expect(Object.keys(record ?? {}).sort()).toEqual([
      "createdAt",
      "failureCode",
      "id",
      "kind",
      "mime",
      "origin",
      "originUrl",
      "outline",
      "sizeBytes",
      "status",
      "summary",
      "title",
    ]);
    expect(record).toMatchObject({
      id: "material-1",
      summary: "A short summary.",
      originUrl: "https://example.org/biology",
    });
  });

  it("exports only the owner's materials and reads at most EXPORT_MATERIAL_LIMIT", async () => {
    const { section, limits } = sectionOver([
      recordOf(OWNER, "material-1"),
      recordOf(OTHER, "material-2"),
    ]);
    const records = await collect(section, OWNER);
    expect(records.map((record) => record.id)).toEqual(["material-1"]);
    expect(limits).toEqual([{ ownerId: OWNER, limit: EXPORT_MATERIAL_LIMIT }]);
  });

  it("stops when the export is aborted", async () => {
    const { section } = sectionOver([recordOf(OWNER, "material-1")]);
    const controller = new AbortController();
    controller.abort();
    await expect(collect(section, OWNER, controller.signal)).rejects.toThrow();
  });
});

/** A material row whose blob key is the one intake stores its original under. */
function storedRow(ownerId: string, id: string): MaterialRecord {
  return { ...recordOf(ownerId, id), blobKey: materialBlobKey(id) };
}

function originalsOver(rows: readonly MaterialRecord[], blobs: BlobStore): FileSetSection {
  const store: Pick<MaterialsStore, "list"> = {
    list: (ownerId) => Promise.resolve(rows.filter((row) => row.ownerId === ownerId)),
  };
  return createMaterialOriginalsSection({ store, blobs, originals });
}

/** Stores one original the way intake does: sealed under the owner and material AAD. */
async function storeOriginal(
  blobs: BlobStore,
  ownerId: string,
  id: string,
  text: string,
): Promise<void> {
  await blobs.put(
    materialBlobKey(id),
    originals.seal(
      originalAad(ownerId, id),
      oneChunk(() => new TextEncoder().encode(text)),
    ),
  );
}

async function filesOf(
  section: FileSetSection,
  ownerId: string,
  signal = new AbortController().signal,
) {
  const out: { key: string; text: string }[] = [];
  for await (const file of section.files({ ownerId, signal })) {
    out.push({ key: file.key, text: decoder.decode(await collectBytes(file.chunks)) });
  }
  return out;
}

describe("createMaterialOriginalsSection", () => {
  it("declares a partial file set named materials-original whose notes name the per-file entries", () => {
    const section = originalsOver([], createMemoryBlobStore());
    expect(section).toMatchObject({
      kind: "files",
      name: "materials-original",
      coverage: "partial",
    });
    expect(section.notes).toContain("materials-original-<id>.bin");
  });

  it("streams each stored original as plaintext, keyed by its material id", async () => {
    const blobs = createMemoryBlobStore();
    await storeOriginal(blobs, OWNER, "m-1", "alpha");
    await storeOriginal(blobs, OWNER, "m-2", "beta");
    const section = originalsOver([storedRow(OWNER, "m-1"), storedRow(OWNER, "m-2")], blobs);

    expect(await filesOf(section, OWNER)).toEqual([
      { key: "m-1.bin", text: "alpha" },
      { key: "m-2.bin", text: "beta" },
    ]);
  });

  it("skips a material with no stored original, and reads only the owner's materials", async () => {
    const blobs = createMemoryBlobStore();
    await storeOriginal(blobs, OWNER, "m-1", "alpha");
    await storeOriginal(blobs, OTHER, "m-3", "gamma");
    const section = originalsOver(
      [storedRow(OWNER, "m-1"), storedRow(OWNER, "m-2"), storedRow(OTHER, "m-3")],
      blobs,
    );

    expect(await filesOf(section, OWNER)).toEqual([{ key: "m-1.bin", text: "alpha" }]);
  });

  it("fails the export rather than writing bytes sealed under another owner", async () => {
    const blobs = createMemoryBlobStore();
    await storeOriginal(blobs, OTHER, "m-1", "alpha");
    const section = originalsOver([storedRow(OWNER, "m-1")], blobs);

    await expect(filesOf(section, OWNER)).rejects.toBeInstanceOf(OriginalUnreadable);
  });

  it("stops when the export is aborted", async () => {
    const blobs = createMemoryBlobStore();
    await storeOriginal(blobs, OWNER, "m-1", "alpha");
    const section = originalsOver([storedRow(OWNER, "m-1")], blobs);
    const controller = new AbortController();
    controller.abort();

    await expect(filesOf(section, OWNER, controller.signal)).rejects.toThrow();
  });
});
