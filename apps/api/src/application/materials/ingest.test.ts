import { describe, expect, it } from "vitest";
import { DECLARED_COUNTERS, DECLARED_HISTOGRAMS } from "../../adapters/metrics/registry.js";
import { openVector } from "./vectors.js";
import {
  context,
  DIMENSIONS,
  harness,
  jobOf,
  MATERIAL,
  MODEL,
  OTHER,
  OWNER,
  putText,
  record,
  status,
  vectorFor,
} from "./ingest.harness.js";

describe("createIngestHandler: ready path", () => {
  it("ingests a queued material to ready with sealed vectors and an outline", async () => {
    const h = harness();
    putText(h.blobs, "# Title\n\nFirst paragraph.\n\nSecond paragraph.");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(status(h)).toBe("ready");
    const completed = h.store.completed;
    expect(completed?.chunks.map((chunk) => chunk.ordinal)).toEqual([0, 1]);
    for (const chunk of completed?.chunks ?? []) {
      expect(chunk.embedding.model).toBe(MODEL);
      const opened = await openVector(h.cipher, OWNER, chunk.embedding, DIMENSIONS);
      expect(Array.from(opened)).toEqual(Array.from(vectorFor(chunk.content)));
    }
    expect(completed?.summary).toBe("First paragraph.");
    expect(completed?.outline).toEqual([{ title: "Title", children: [] }]);
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "ready",
      }),
    ).toBe(1);
    expect(h.backend.observations(DECLARED_HISTOGRAMS.materialIngestDuration.name)).toHaveLength(1);
  });
});

describe("createIngestHandler: parse failures", () => {
  it("fails a corrupt file with the parser code and does not retry", async () => {
    const h = harness();
    putText(h.blobs, "%%corrupt");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "corrupt-file",
    });
    expect(h.embedder.batches).toEqual([]);
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "failed",
      }),
    ).toBe(1);
  });
});

describe("createIngestHandler: skipped jobs", () => {
  it("skips a material that is no longer queued without parsing it", async () => {
    const h = harness({ records: [record({ status: "ready" })] });
    putText(h.blobs, "A paragraph.");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.parsing.calls).toBe(0);
    expect(status(h)).toBe("ready");
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "skipped",
      }),
    ).toBe(1);
  });

  it("skips a job for a missing material or one owned by someone else", async () => {
    const h = harness();
    putText(h.blobs, "A paragraph.");
    await expect(h.handler(jobOf(1, OTHER), context)).resolves.toBeNull();
    await expect(
      h.handler(jobOf(1, OWNER, "00000000-0000-4000-8000-0000000000d4"), context),
    ).resolves.toBeNull();

    expect(status(h)).toBe("queued");
    expect(h.parsing.calls).toBe(0);
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "unknown",
        outcome: "skipped",
      }),
    ).toBe(2);
  });
});
