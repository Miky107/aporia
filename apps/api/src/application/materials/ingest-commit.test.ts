import { describe, expect, it } from "vitest";
import { DECLARED_COUNTERS } from "../../adapters/metrics/registry.js";
import { context, harness, jobOf, MATERIAL, OWNER, putText, status } from "./ingest.harness.js";

describe("createIngestHandler: commit re-check (purge gap)", () => {
  it("aborts without writing when the material is removed before the commit", async () => {
    const h = harness();
    putText(h.blobs, "A paragraph.");
    const readRow = h.store.get;
    let reads = 0;
    // The first read is the handler's own; the second is the re-check just before the commit, which finds no row.
    h.store.get = (ownerId, id) => {
      reads += 1;
      return reads === 1 ? readRow(ownerId, id) : Promise.resolve(undefined);
    };
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.completed).toBeUndefined();
    expect(status(h)).toBe("processing");
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "aborted",
      }),
    ).toBe(1);
  });

  it("fails the material with erasure-pending, without retrying, when the owner's account erasure is pending", async () => {
    const h = harness();
    putText(h.blobs, "A paragraph.");
    h.erasures.pendingOwners.add(OWNER);
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.completed).toBeUndefined();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "erasure-pending",
    });
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "aborted",
      }),
    ).toBe(1);
  });
});
