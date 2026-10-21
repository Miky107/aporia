import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, type Stats } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { BlobStore } from "../../ports/blob-store.js";
import { assertBlobKey } from "./key.js";

export interface LocalBlobStoreOptions {
  readonly root: string;
}

async function writeObject(
  root: string,
  key: string,
  chunks: AsyncIterable<Uint8Array>,
): Promise<{ readonly sizeBytes: number }> {
  assertBlobKey(key);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const target = join(root, key);
  const partial = `${target}.${randomUUID()}.partial`;
  const tally = { sizeBytes: 0 };
  try {
    await pipeline(
      Readable.from(countBytes(chunks, tally)),
      createWriteStream(partial, { mode: 0o600 }),
    );
    await rename(partial, target);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
  return { sizeBytes: tally.sizeBytes };
}

/**
 * Objects as files under one directory. A write goes to a partial file that is renamed only when complete, so a failed
 * write leaves no readable object. Keys are single path segments (see assertBlobKey), so none can leave the root.
 */
export function createLocalBlobStore(options: LocalBlobStoreOptions): BlobStore {
  const { root } = options;
  return {
    async put(key, chunks) {
      return writeObject(root, key, chunks);
    },
    async open(key) {
      assertBlobKey(key);
      const path = join(root, key);
      try {
        const info = await stat(path);
        return {
          sizeBytes: info.size,
          chunks: createReadStream(path) as AsyncIterable<Uint8Array>,
        };
      } catch (error) {
        if (isNotFound(error)) return undefined;
        throw error;
      }
    },
    async delete(key) {
      assertBlobKey(key);
      await rm(join(root, key), { force: true });
    },
    async *list(prefix) {
      let names: string[];
      try {
        names = await readdir(root);
      } catch (error) {
        if (isNotFound(error)) return;
        throw error;
      }
      for (const name of names) {
        if (!name.startsWith(prefix) || name.endsWith(".partial")) continue;
        let info: Stats;
        try {
          info = await stat(join(root, name));
        } catch (error) {
          if (isNotFound(error)) continue;
          throw error;
        }
        if (info.isFile()) yield { key: name, modifiedAt: info.mtime };
      }
    },
  };
}

async function* countBytes(
  chunks: AsyncIterable<Uint8Array>,
  tally: { sizeBytes: number },
): AsyncGenerator<Uint8Array> {
  for await (const chunk of chunks) {
    tally.sizeBytes += chunk.byteLength;
    yield chunk;
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
