import { describe, expect, it } from "vitest";
import type { BlobStore } from "../ports/blob-store.js";

/** Contract every BlobStore adapter must honour. Adapters run it with a fresh store per test. */
export function blobStoreContract(createStore: () => BlobStore | Promise<BlobStore>): void {
  describe("blob store contract", () => {
    it("returns the bytes and size of a written object", async () => {
      const store = await createStore();
      const written = await store.put("object-a", chunksOf("hola", " mundo"));
      const readable = await store.open("object-a");
      expect(written.sizeBytes).toBe(10);
      expect(readable?.sizeBytes).toBe(10);
      expect(await collect(readable?.chunks)).toBe("hola mundo");
    });

    it("answers undefined for an unknown key", async () => {
      const store = await createStore();
      expect(await store.open("missing")).toBeUndefined();
    });

    it("forgets an object after delete, and delete of an unknown key is a no-op", async () => {
      const store = await createStore();
      await store.put("object-b", chunksOf("x"));
      await store.delete("object-b");
      await store.delete("never-written");
      expect(await store.open("object-b")).toBeUndefined();
    });

    it("rejects keys that are not single safe segments", async () => {
      const store = await createStore();
      await expect(store.put("materials/owner/id", chunksOf("x"))).rejects.toThrow();
      await expect(store.put("../escape", chunksOf("x"))).rejects.toThrow();
      await expect(store.open("a/b")).rejects.toThrow();
      await expect(store.delete("..")).rejects.toThrow();
    });

    it("leaves no readable object when the source stream fails midway", async () => {
      const store = await createStore();
      await expect(store.put("object-c", failingChunks())).rejects.toThrow("source failed");
      expect(await store.open("object-c")).toBeUndefined();
    });

    it("lists only the keys under the prefix, each with the time it was written", async () => {
      const store = await createStore();
      expect(await collectEntries(store.list("material-"))).toEqual([]);
      const before = Date.now();
      await store.put("material-a1", chunksOf("x"));
      await store.put("material-b2", chunksOf("y"));
      await store.put("export-c3", chunksOf("z"));
      const listed = await collectEntries(store.list("material-"));
      expect(listed.map((entry) => entry.key).sort()).toEqual(["material-a1", "material-b2"]);
      for (const entry of listed) {
        expect(entry.modifiedAt).toBeInstanceOf(Date);
        expect(entry.modifiedAt.getTime()).toBeGreaterThan(before - 5_000);
      }
    });

    it("does not list a write that failed, or an object after delete", async () => {
      const store = await createStore();
      await expect(store.put("material-c3", failingChunks())).rejects.toThrow("source failed");
      await store.put("material-d4", chunksOf("w"));
      await store.delete("material-d4");
      expect(await collectEntries(store.list("material-"))).toEqual([]);
    });
  });
}

async function collectEntries(
  entries: AsyncIterable<{ readonly key: string; readonly modifiedAt: Date }>,
): Promise<{ readonly key: string; readonly modifiedAt: Date }[]> {
  const out: { readonly key: string; readonly modifiedAt: Date }[] = [];
  for await (const entry of entries) out.push(entry);
  return out;
}

/** A source that yields one chunk and then fails. Shared with adapter tests that need a broken stream. */
export function failingChunks(): AsyncIterable<Uint8Array> {
  let step = 0;
  return {
    [Symbol.asyncIterator]() {
      return {
        next(): Promise<IteratorResult<Uint8Array>> {
          step += 1;
          if (step === 1)
            return Promise.resolve({ done: false, value: new TextEncoder().encode("partial") });
          return Promise.reject(new Error("source failed"));
        },
      };
    },
  };
}

function chunksOf(...parts: string[]): AsyncIterable<Uint8Array> {
  const encoded = parts.map((part) => new TextEncoder().encode(part));
  let index = 0;
  return {
    [Symbol.asyncIterator]() {
      return {
        next(): Promise<IteratorResult<Uint8Array>> {
          const value = encoded[index];
          index += 1;
          if (value === undefined) return Promise.resolve({ done: true, value: undefined });
          return Promise.resolve({ done: false, value });
        },
      };
    },
  };
}

async function collect(chunks: AsyncIterable<Uint8Array> | undefined): Promise<string> {
  if (chunks === undefined) return "";
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(Buffer.from(chunk));
  return Buffer.concat(parts).toString("utf8");
}
