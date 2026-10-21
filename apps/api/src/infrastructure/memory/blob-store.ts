import type { BlobReadable, BlobStore } from "../../ports/blob-store.js";
import { oneChunk } from "../../application/export/one-chunk.js";
import { assertBlobKey } from "../blob/key.js";
import { asyncFrom } from "../shared/async-from.js";

/**
 * Process-local blob store (tests and `APORIA_PERSISTENCE=memory`): nothing is written to disk. It holds each object
 * whole, which is fine at test sizes; the local adapter streams.
 */
export function createMemoryBlobStore(): BlobStore {
  const objects = new Map<string, { readonly bytes: Uint8Array; readonly modifiedAt: Date }>();
  return {
    async put(key, chunks) {
      assertBlobKey(key);
      const parts: Uint8Array[] = [];
      for await (const chunk of chunks) parts.push(chunk.slice());
      const bytes = concat(parts);
      objects.set(key, { bytes, modifiedAt: new Date() });
      return { sizeBytes: bytes.byteLength };
    },
    open: (key) =>
      Promise.resolve().then(() => {
        assertBlobKey(key);
        const stored = objects.get(key);
        if (stored === undefined) return undefined;
        const readable: BlobReadable = {
          sizeBytes: stored.bytes.byteLength,
          chunks: oneChunk(() => stored.bytes),
        };
        return readable;
      }),
    delete: (key) =>
      Promise.resolve().then(() => {
        assertBlobKey(key);
        objects.delete(key);
      }),
    list: (prefix) =>
      asyncFrom(() =>
        [...objects]
          .filter(([key]) => key.startsWith(prefix))
          .map(([key, stored]) => ({ key, modifiedAt: stored.modifiedAt })),
      ),
  };
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}
