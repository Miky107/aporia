import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { OriginalUnreadable, type OriginalCipher } from "../../application/materials/originals.js";
import type { Keyring } from "./keyring.js";

/*
 * Streamed original, format version 1. AES-256-GCM, one frame per 64 KiB of plaintext, so neither side buffers a file.
 *   header   version (1 byte, 1), keyId length (1 byte), keyId (utf-8), object nonce (8 random bytes)
 *   frames   one or more, the last one marked final: flag (1 byte, 0 or 1), ciphertext length (4 bytes, big-endian),
 *            ciphertext, tag (16 bytes)
 *   nonce    object nonce || frame counter (4 bytes, big-endian, from 0)
 *   AAD      caller's AAD || flag, so a frame cannot be moved, reordered, dropped or marked final early
 * An empty plaintext is a single final frame with no ciphertext. The keyId names the key, as in the envelope format.
 */
const FORMAT_VERSION = 1;
const CIPHER = "aes-256-gcm";
const FRAME_BYTES = 64 * 1024;
const OBJECT_NONCE_BYTES = 8;
const TAG_BYTES = 16;
const FRAME_HEADER_BYTES = 5;
const KEY_ID = /^[A-Za-z0-9_-]{1,64}$/u;

/** Seals and opens original files under the keyring's active key (seal) or whichever key the header names (open). */
export function createBlobCipher(keyring: Keyring): OriginalCipher {
  const keyId = Buffer.from(keyring.activeKeyId, "utf8");
  if (!KEY_ID.test(keyring.activeKeyId))
    throw new Error("the active vault key id is not a valid key id");
  return {
    sealedLength: (plaintextBytes) => {
      const frames = Math.max(1, Math.ceil(plaintextBytes / FRAME_BYTES));
      return (
        2 +
        keyId.length +
        OBJECT_NONCE_BYTES +
        plaintextBytes +
        frames * (FRAME_HEADER_BYTES + TAG_BYTES)
      );
    },
    seal: (aad, plaintext) => sealStream(keyring, aad, plaintext),
    open: (aad, sealed) => openStream(keyring, aad, sealed),
  };
}

async function* sealStream(
  keyring: Keyring,
  aad: Uint8Array,
  plaintext: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  const key = activeKey(keyring);
  const keyId = Buffer.from(keyring.activeKeyId, "utf8");
  const objectNonce = randomBytes(OBJECT_NONCE_BYTES);
  yield Buffer.concat([Buffer.from([FORMAT_VERSION, keyId.length]), keyId, objectNonce]);
  let pending = Buffer.alloc(0);
  let counter = 0;
  for await (const part of plaintext) {
    pending = Buffer.concat([pending, part]);
    // Keep the last frame non-empty: it is the one marked final, so a full frame waits until more bytes or the end.
    while (pending.length > FRAME_BYTES) {
      yield sealFrame({
        key,
        objectNonce,
        counter,
        final: false,
        aad,
        body: pending.subarray(0, FRAME_BYTES),
      });
      counter += 1;
      pending = pending.subarray(FRAME_BYTES);
    }
  }
  yield sealFrame({ key, objectNonce, counter, final: true, aad, body: pending });
}

async function* openStream(
  keyring: Keyring,
  aad: Uint8Array,
  sealed: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  const reader = new ChunkReader(sealed);
  try {
    const header = await reader.take(2);
    if (header.readUInt8(0) !== FORMAT_VERSION) throw new OriginalUnreadable();
    const keyId = (await reader.take(header.readUInt8(1))).toString("utf8");
    const key = keyring.keys.get(keyId);
    if (key === undefined) throw new OriginalUnreadable();
    const objectNonce = await reader.take(OBJECT_NONCE_BYTES);
    let counter = 0;
    let final = false;
    while (!final) {
      const frameHead = await reader.take(FRAME_HEADER_BYTES);
      const flag = frameHead.readUInt8(0);
      const length = frameHead.readUInt32BE(1);
      if ((flag !== 0 && flag !== 1) || length > FRAME_BYTES) throw new OriginalUnreadable();
      const body = await reader.take(length);
      const tag = await reader.take(TAG_BYTES);
      final = flag === 1;
      const plain = openFrame({ key, objectNonce, counter, final, aad, body, tag });
      counter += 1;
      if (plain.length > 0) yield plain;
    }
    if (!(await reader.ended())) throw new OriginalUnreadable();
  } finally {
    await reader.close();
  }
}

function activeKey(keyring: Keyring): Buffer {
  const key = keyring.keys.get(keyring.activeKeyId);
  if (key === undefined) throw new Error("the active vault key is not in the keyring");
  return key;
}

function frameNonce(objectNonce: Buffer, counter: number): Buffer {
  const index = Buffer.alloc(4);
  index.writeUInt32BE(counter);
  return Buffer.concat([objectNonce, index]);
}

function frameAad(aad: Uint8Array, final: boolean): Buffer {
  return Buffer.concat([Buffer.from(aad), Buffer.from([final ? 1 : 0])]);
}

/** One frame's inputs: the object's key and nonce, the frame's position and finality, the caller's AAD and its body. */
interface FrameInput {
  readonly key: Buffer;
  readonly objectNonce: Buffer;
  readonly counter: number;
  readonly final: boolean;
  readonly aad: Uint8Array;
  readonly body: Buffer;
}

interface OpenFrameInput extends FrameInput {
  readonly tag: Buffer;
}

function sealFrame({ key, objectNonce, counter, final, aad, body }: FrameInput): Buffer {
  const cipher = createCipheriv(CIPHER, key, frameNonce(objectNonce, counter), {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(frameAad(aad, final));
  const ciphertext = Buffer.concat([cipher.update(body), cipher.final()]);
  const head = Buffer.alloc(FRAME_HEADER_BYTES);
  head.writeUInt8(final ? 1 : 0, 0);
  head.writeUInt32BE(ciphertext.length, 1);
  return Buffer.concat([head, ciphertext, cipher.getAuthTag()]);
}

function openFrame({ key, objectNonce, counter, final, aad, body, tag }: OpenFrameInput): Buffer {
  const decipher = createDecipheriv(CIPHER, key, frameNonce(objectNonce, counter), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(frameAad(aad, final));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new OriginalUnreadable();
  }
}

/** Reads exact byte counts from a chunked source. A source that ends early is a truncated object. */
class ChunkReader {
  private readonly iterator: AsyncIterator<Uint8Array>;
  private buffered: Buffer = Buffer.alloc(0);
  private exhausted = false;

  constructor(source: AsyncIterable<Uint8Array>) {
    this.iterator = source[Symbol.asyncIterator]();
  }

  async take(count: number): Promise<Buffer> {
    while (this.buffered.length < count) {
      if (!(await this.pull())) throw new OriginalUnreadable();
    }
    const out = this.buffered.subarray(0, count);
    this.buffered = this.buffered.subarray(count);
    return out;
  }

  /** True when the source holds no further byte. */
  async ended(): Promise<boolean> {
    while (this.buffered.length === 0) {
      if (!(await this.pull())) return true;
    }
    return false;
  }

  async close(): Promise<void> {
    if (!this.exhausted) await this.iterator.return?.();
  }

  private async pull(): Promise<boolean> {
    if (this.exhausted) return false;
    const step = await this.iterator.next();
    if (step.done === true) {
      this.exhausted = true;
      return false;
    }
    this.buffered = Buffer.concat([this.buffered, step.value]);
    return true;
  }
}
