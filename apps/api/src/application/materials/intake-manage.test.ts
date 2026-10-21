import { describe, expect, it } from "vitest";
import { createMemoryBlobStore } from "../../infrastructure/memory/blob-store.js";
import { materialBlobKey } from "./intake.js";
import { MATERIAL_LIST_MAX } from "./limits.js";
import { enc, harness, rejectionOf, storedText, streamOf, upload } from "./intake.harness.js";

describe("list, get and remove", () => {
  it("keeps each owner's materials to themselves and deletes the object on removal", async () => {
    const h = harness();
    const mine = await h.intake.upload("alice", upload("a.md", "# Alice\n"));
    const theirs = await h.intake.upload("bob", upload("b.md", "# Bob\n"));

    expect((await h.intake.list("alice", 10)).map((view) => view.id)).toEqual([mine.material.id]);
    expect(await h.intake.get("bob", mine.material.id)).toBeUndefined();
    expect(await h.intake.remove("bob", mine.material.id)).toBe(false);
    expect(await storedText(h, "alice", mine.material.id)).toBe("# Alice\n");

    expect(await h.intake.get("alice", mine.material.id)).toBeDefined();
    expect(await h.intake.remove("alice", mine.material.id)).toBe(true);
    expect(await storedText(h, "alice", mine.material.id)).toBeUndefined();
    expect(await h.intake.remove("alice", mine.material.id)).toBe(false);

    expect(await h.intake.get("bob", theirs.material.id)).toBeDefined();
  });

  it("caps the list at MATERIAL_LIST_MAX", async () => {
    const h = harness();
    await h.intake.list("alice", MATERIAL_LIST_MAX * 5);
    expect(h.listLimits).toEqual([MATERIAL_LIST_MAX]);
  });
});

describe("materialBlobKey", () => {
  it("is a single segment that the memory blob store accepts", async () => {
    const blobs = createMemoryBlobStore();
    expect(materialBlobKey("m1")).toBe("material-m1");
    await expect(blobs.put(materialBlobKey("m1"), streamOf(enc("x")).body)).resolves.toEqual({
      sizeBytes: 1,
    });
  });

  it("would be refused by the blob store if the owner were part of the key", async () => {
    const blobs = createMemoryBlobStore();
    await expect(blobs.put("materials/alice/m1", streamOf(enc("x")).body)).rejects.toThrow();
  });
});

describe("metrics", () => {
  it("counts each intake attempt by origin and outcome", async () => {
    const h = harness();
    await h.intake.upload("alice", upload("a.md", "# A\n"));
    await h.intake.upload("alice", upload("b.md", "# A\n"));
    await rejectionOf(() => h.intake.upload("alice", upload("e.txt", "")));
    await rejectionOf(() => h.intake.importGit("alice", { url: "http://example.com/a.git" }));

    expect(h.metrics).toEqual([
      { origin: "upload", outcome: "created" },
      { origin: "upload", outcome: "duplicate" },
      { origin: "upload", outcome: "empty" },
      { origin: "git", outcome: "git-url-not-allowed" },
    ]);
  });
});
