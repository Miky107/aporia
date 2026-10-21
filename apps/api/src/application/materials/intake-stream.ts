import type { Hash } from "node:crypto";
import { tooLarge } from "./intake-refusals.js";
import { MATERIAL_MAX_BYTES, MATERIAL_SNIFF_BYTES } from "./limits.js";

export interface Peeked {
  readonly head: Uint8Array;
  readonly body: AsyncIterable<Uint8Array>;
}

/** Reads until the sniff window is full or the body ends. The bytes read are replayed in front of the rest. */
export async function peekHead(iterator: AsyncIterator<Uint8Array>): Promise<Peeked> {
  const prefix: Uint8Array[] = [];
  let size = 0;
  let ended = false;
  while (size < MATERIAL_SNIFF_BYTES) {
    const next = await iterator.next();
    if (next.done === true) {
      ended = true;
      break;
    }
    prefix.push(next.value);
    size += next.value.byteLength;
  }
  return { head: concat(prefix, size), body: replay(prefix, iterator, ended) };
}

/** Counts and hashes the plaintext as it passes, so the row records the original's size and digest. */
export async function* measure(
  chunks: AsyncIterable<Uint8Array>,
  digest: Hash,
  tally: { sizeBytes: number },
): AsyncGenerator<Uint8Array> {
  for await (const chunk of chunks) {
    tally.sizeBytes += chunk.byteLength;
    if (tally.sizeBytes > MATERIAL_MAX_BYTES) {
      throw tooLarge(`The file is larger than ${String(MATERIAL_MAX_BYTES / 1024 / 1024)} MiB.`);
    }
    digest.update(chunk);
    yield chunk;
  }
}

async function* replay(
  prefix: readonly Uint8Array[],
  iterator: AsyncIterator<Uint8Array>,
  ended: boolean,
): AsyncGenerator<Uint8Array> {
  yield* prefix;
  if (ended) return;
  let next = await iterator.next();
  while (next.done !== true) {
    yield next.value;
    next = await iterator.next();
  }
}

function concat(parts: readonly Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}
