import { describe, expect, it } from "vitest";
import type { MaterialOutliner } from "../../ports/materials.js";
import { INGEST_EMBED_BATCH, MATERIAL_MAX_BYTES } from "./limits.js";
import { originalAad } from "./originals.js";
import {
  BLOB,
  context,
  encoder,
  harness,
  jobOf,
  MATERIAL,
  OWNER,
  putText,
  sealedFixture,
  status,
} from "./ingest.harness.js";

describe("createIngestHandler: empty and missing blobs", () => {
  it("fails an empty document with empty-document", async () => {
    const h = harness();
    putText(h.blobs, "   \n\n  ");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "empty-document",
    });
    expect(h.embedder.batches).toEqual([]);
  });

  it("fails a material whose blob is missing with blob-missing", async () => {
    const h = harness();
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "blob-missing",
    });
  });

  it("fails a blob over the size cap with too-large before reading it", async () => {
    const h = harness();
    h.blobs.objects.set(BLOB, {
      sizeBytes: h.originals.sealedLength(MATERIAL_MAX_BYTES) + 1,
      bytes: new Uint8Array(0),
    });
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "too-large",
    });
  });

  it("embeds the chunks in batches of INGEST_EMBED_BATCH", async () => {
    const h = harness();
    const paragraphs = Array.from(
      { length: INGEST_EMBED_BATCH * 2 + 6 },
      (_, i) => `Paragraph ${String(i)}.`,
    );
    putText(h.blobs, paragraphs.join("\n\n"));
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.embedder.batches).toEqual([INGEST_EMBED_BATCH, INGEST_EMBED_BATCH, 6]);
    expect(h.store.completed?.chunks).toHaveLength(INGEST_EMBED_BATCH * 2 + 6);
  });
});

describe("createIngestHandler: outliner", () => {
  it("tolerates an outliner failure: the material is ready with no summary or outline", async () => {
    const failing: MaterialOutliner = { outline: () => Promise.reject(new Error("model timeout")) };
    const h = harness({ outliner: failing });
    putText(h.blobs, "A paragraph.");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.completed).toMatchObject({ summary: null, outline: [] });
    expect(status(h)).toBe("ready");
  });

  it("caps the headings the outliner reads to the material.outline input budget", async () => {
    let seen: readonly string[] = [];
    const capture: MaterialOutliner = {
      outline: (input) => {
        seen = input.headings;
        return Promise.resolve({ summary: null, outline: [] });
      },
    };
    const h = harness({ outliner: capture });
    const heading = (i: number) => `## Section ${String(i)} ${"x".repeat(200)}`;
    const sections = Array.from({ length: 100 }, (_, i) => `${heading(i)}\n\nBody ${String(i)}.`);
    putText(h.blobs, sections.join("\n\n"));
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(status(h)).toBe("ready");
    expect(seen[0]).toBe(heading(0));
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.length).toBeLessThan(sections.length);
    expect(seen.join("\n").length).toBeLessThanOrEqual(7000);
  });
});

describe("createIngestHandler: original files", () => {
  it("fails with original-unreadable when the blob was sealed for another material", async () => {
    const h = harness();
    const bytes = sealedFixture(
      "A paragraph.",
      originalAad(OWNER, "00000000-0000-4000-8000-0000000000e5"),
    );
    h.blobs.objects.set(BLOB, { sizeBytes: bytes.byteLength, bytes });
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "original-unreadable",
    });
    expect(h.embedder.batches).toEqual([]);
  });

  it("fails with original-unreadable when the stored bytes are not sealed at all", async () => {
    const h = harness();
    const bytes = encoder.encode("A paragraph.");
    h.blobs.objects.set(BLOB, { sizeBytes: bytes.byteLength, bytes });
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "original-unreadable",
    });
  });
});
