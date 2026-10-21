import { describe, expect, it } from "vitest";
import { eraseOwnerMaterials } from "./erase.js";

const OWNER = "owner-a";

function fakes(keys: readonly string[], failingKeys: readonly string[] = []) {
  const calls: string[] = [];
  const deleted: string[] = [];
  const store = {
    eraseOwner: (ownerId: string) => {
      calls.push(`eraseOwner:${ownerId}`);
      return Promise.resolve(keys);
    },
  };
  const blobs = {
    delete: (key: string) => {
      calls.push(`delete:${key}`);
      if (failingKeys.includes(key)) return Promise.reject(new Error(`storage refused ${key}`));
      deleted.push(key);
      return Promise.resolve();
    },
  };
  return { store, blobs, calls, deleted };
}

describe("eraseOwnerMaterials", () => {
  it("removes the rows first, then deletes every blob object", async () => {
    const f = fakes(["blob-1", "blob-2"]);
    const erase = eraseOwnerMaterials({ store: f.store, blobs: f.blobs });
    await expect(erase(OWNER)).resolves.toEqual({ deleted: 2, failed: 0 });
    expect(f.calls).toEqual([`eraseOwner:${OWNER}`, "delete:blob-1", "delete:blob-2"]);
  });

  it("counts a failed blob delete and keeps going with the rest", async () => {
    const f = fakes(["blob-1", "blob-2", "blob-3"], ["blob-2"]);
    const erase = eraseOwnerMaterials({ store: f.store, blobs: f.blobs });
    await expect(erase(OWNER)).resolves.toEqual({ deleted: 2, failed: 1 });
    expect(f.calls).toContain("delete:blob-3");
    expect(f.deleted).toEqual(["blob-1", "blob-3"]);
  });

  it("reports zero work for an owner with no materials", async () => {
    const f = fakes([]);
    const erase = eraseOwnerMaterials({ store: f.store, blobs: f.blobs });
    await expect(erase(OWNER)).resolves.toEqual({ deleted: 0, failed: 0 });
    expect(f.calls).toEqual([`eraseOwner:${OWNER}`]);
  });

  it("propagates a failure of the row removal, since no blob can be found without it", async () => {
    const store = { eraseOwner: () => Promise.reject(new Error("database unavailable")) };
    const erase = eraseOwnerMaterials({ store, blobs: { delete: () => Promise.resolve() } });
    await expect(erase(OWNER)).rejects.toThrow("database unavailable");
  });
});
