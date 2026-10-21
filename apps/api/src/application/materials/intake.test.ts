import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { MaterialRejected } from "./errors.js";
import { MATERIALS_INGEST_JOB, materialBlobKey } from "./intake.js";
import { MATERIAL_MAX_BYTES } from "./limits.js";
import { OriginalUnreadable, originalAad } from "./originals.js";
import {
  MIB,
  bytesOf,
  enc,
  errorOf,
  harness,
  rejectionOf,
  storedBytes,
  storedText,
  streamOf,
  upload,
} from "./intake.harness.js";

describe("upload", () => {
  it("stores the content, queues one ingest job and returns a view without storage internals", async () => {
    const h = harness();
    const text = "# Hello\n\nworld";
    const accepted = await h.intake.upload("alice", upload("Notes.md", text));

    const { material } = accepted;
    expect(accepted.created).toBe(true);
    expect(material).toMatchObject({
      id: "m1",
      title: "Notes",
      kind: "markdown",
      origin: "upload",
      mime: "text/markdown",
      sizeBytes: enc(text).byteLength,
      status: "queued",
    });
    expect(material).not.toHaveProperty("blobKey");
    expect(material).not.toHaveProperty("sha256");
    expect(await storedText(h, "alice", "m1")).toBe(text);
    expect(h.enqueued).toEqual([
      {
        kind: MATERIALS_INGEST_JOB,
        ownerId: "alice",
        payload: { materialId: "m1" },
        dedupeKey: "material:m1",
      },
    ]);
  });

  it("replays a body split across chunks byte for byte and hashes all of it", async () => {
    const h = harness();
    const parts = [enc("# Title\n"), enc("x".repeat(5000)), enc("tail\n")];
    await h.intake.upload("alice", {
      filename: "long.md",
      contentType: undefined,
      body: streamOf(...parts).body,
    });

    const whole = Buffer.concat(parts);
    expect(await storedBytes(h, "alice", "m1")).toEqual(whole);
    expect(h.rows.get("m1")?.sha256).toBe(createHash("sha256").update(whole).digest("hex"));
  });

  it("seals the original at rest, so it opens only for its owner and material (ADR-042)", async () => {
    const h = harness();
    const text = "# Secret\n\nnot in the clear";
    await h.intake.upload("alice", upload("s.md", text));

    const stored = await h.blobs.open(materialBlobKey("m1"));
    if (stored === undefined) throw new Error("expected a stored original");
    expect((await bytesOf(stored.chunks)).includes(Buffer.from(text))).toBe(false);

    const again = await h.blobs.open(materialBlobKey("m1"));
    if (again === undefined) throw new Error("expected a stored original");
    await expect(
      bytesOf(h.originals.open(originalAad("bob", "m1"), again.chunks)),
    ).rejects.toBeInstanceOf(OriginalUnreadable);
  });
});

describe("upload dedupe", () => {
  it("returns the existing material for identical content and removes the new object", async () => {
    const h = harness();
    const first = await h.intake.upload("alice", upload("a.md", "# Same\n"));
    const second = await h.intake.upload("alice", upload("copy.md", "# Same\n"));

    expect(second.created).toBe(false);
    expect(second.material.id).toBe(first.material.id);
    expect(h.enqueued).toHaveLength(1);
    expect(await storedText(h, "alice", "m2")).toBeUndefined();
    expect(await storedText(h, "alice", "m1")).toBe("# Same\n");
  });

  it("keeps dedupe per owner, so another owner's identical content is stored", async () => {
    const h = harness();
    const alice = await h.intake.upload("alice", upload("a.md", "# Same\n"));
    const bob = await h.intake.upload("bob", upload("a.md", "# Same\n"));

    expect(bob.created).toBe(true);
    expect(bob.material.id).not.toBe(alice.material.id);
    expect(h.rows.size).toBe(2);
  });
});

describe("upload refusals", () => {
  it("refuses empty uploads before anything is stored", async () => {
    const h = harness();
    const error = await rejectionOf(() => h.intake.upload("alice", upload("e.txt", "")));

    expect(error.code).toBe("empty");
    expect(error.status).toBe(422);
    expect(h.rows.size).toBe(0);
    expect(h.enqueued).toEqual([]);
  });

  it("refuses binary content as unsupported-type", async () => {
    const h = harness();
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const error = await rejectionOf(() =>
      h.intake.upload("alice", {
        filename: "photo.png",
        contentType: "image/png",
        body: streamOf(png).body,
      }),
    );

    expect(error.code).toBe("unsupported-type");
    expect(error.status).toBe(415);
    expect(h.rows.size).toBe(0);
  });
});

describe("upload limits and rollback", () => {
  it("refuses a body over the cap while streaming and leaves no object behind", async () => {
    const h = harness();
    const chunks = Array.from({ length: MATERIAL_MAX_BYTES / MIB }, () =>
      new Uint8Array(MIB).fill(0x61),
    );
    chunks.push(new Uint8Array([0x61]));
    const error = await rejectionOf(() =>
      h.intake.upload("alice", {
        filename: "big.txt",
        contentType: undefined,
        body: streamOf(...chunks).body,
      }),
    );

    expect(error.code).toBe("too-large");
    expect(error.status).toBe(413);
    expect(await storedText(h, "alice", "m1")).toBeUndefined();
    expect(h.rows.size).toBe(0);
    expect(h.enqueued).toEqual([]);
  });

  it("rolls back the row and the object when the ingest job cannot be queued", async () => {
    const h = harness({ queueFails: true });
    const error = await errorOf(() => h.intake.upload("alice", upload("a.md", "# Queued\n")));

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(MaterialRejected);
    expect((error as Error).message).toBe("queue down");
    expect(h.rows.size).toBe(0);
    expect(await storedText(h, "alice", "m1")).toBeUndefined();
  });

  it("closes the source when the upload is refused after the head is read", async () => {
    const h = harness();
    const head = new Uint8Array(4096).fill(0x61);
    head[10] = 0;
    const stream = streamOf(head, enc("tail"));
    const error = await rejectionOf(() =>
      h.intake.upload("alice", { filename: "a.txt", contentType: undefined, body: stream.body }),
    );

    expect(error.code).toBe("unsupported-type");
    expect(stream.closed()).toBe(true);
  });
});
