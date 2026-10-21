import { describe, expect, it } from "vitest";
import { DECLARED_COUNTERS } from "../../adapters/metrics/registry.js";
import { EmbeddingUnavailable } from "../../ports/embedding.js";
import { context, harness, jobOf, MATERIAL, putText, status } from "./ingest.harness.js";

describe("createIngestHandler: retries", () => {
  it("rethrows an embedding outage below the attempt limit so the job retries", async () => {
    const h = harness({ maxAttempts: 3 });
    putText(h.blobs, "A paragraph.");
    h.embedder.failure = new EmbeddingUnavailable("embedding backend down");
    await expect(h.handler(jobOf(1), context)).rejects.toThrow(EmbeddingUnavailable);
    expect(status(h)).toBe("processing");
  });

  it("resumes a material left processing by a failed attempt", async () => {
    const h = harness({ maxAttempts: 3 });
    putText(h.blobs, "A paragraph.");
    h.embedder.failure = new EmbeddingUnavailable("embedding backend down");
    await expect(h.handler(jobOf(1), context)).rejects.toThrow(EmbeddingUnavailable);

    h.embedder.failure = undefined;
    await expect(h.handler(jobOf(2), context)).resolves.toBeNull();
    expect(status(h)).toBe("ready");
  });

  it("fails with embedding-unavailable on the last attempt instead of throwing", async () => {
    const h = harness({ maxAttempts: 3 });
    putText(h.blobs, "A paragraph.");
    h.embedder.failure = new EmbeddingUnavailable("embedding backend down");
    await expect(h.handler(jobOf(3), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "embedding-unavailable",
    });
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "failed",
      }),
    ).toBe(1);
  });

  it("ends a non-embedding error as ingest-failed on the last attempt", async () => {
    const h = harness({ maxAttempts: 2 });
    putText(h.blobs, "A paragraph.");
    h.cipher.failure = new Error("key service unreachable");
    await expect(h.handler(jobOf(1), context)).rejects.toThrow("key service unreachable");
    await expect(h.handler(jobOf(2), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "ingest-failed",
    });
  });
});
