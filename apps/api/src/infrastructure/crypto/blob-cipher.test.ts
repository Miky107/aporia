import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { OriginalUnreadable, originalAad } from "../../application/materials/originals.js";
import { asyncFrom } from "../shared/async-from.js";
import { createBlobCipher } from "./blob-cipher.js";
import { buildKeyring, KEY_BYTES, type Keyring } from "./keyring.js";

const FRAME = 64 * 1024;
const AAD = originalAad("owner-1", "material-1");

function keyring(activeKeyId = "k1", ids: readonly string[] = [activeKeyId]): Keyring {
  const keys = new Map(ids.map((id) => [id, randomBytes(KEY_BYTES)] as const));
  return buildKeyring(keys, activeKeyId);
}

/** Feeds `bytes` in pieces of `size`, so frame boundaries and chunk boundaries never line up by design. */
function inPieces(bytes: Uint8Array, size: number): AsyncIterable<Uint8Array> {
  const starts = Array.from({ length: Math.ceil(bytes.length / size) }, (_, index) => index * size);
  return asyncFrom(() => starts.map((start) => bytes.subarray(start, start + size)));
}

async function collect(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(Buffer.from(part));
  return Buffer.concat(parts);
}

async function sealed(
  cipher: ReturnType<typeof createBlobCipher>,
  plain: Uint8Array,
  pieces = 7 * 1024,
): Promise<Buffer> {
  return collect(cipher.seal(AAD, inPieces(plain, pieces)));
}

async function openFails(
  cipher: ReturnType<typeof createBlobCipher>,
  aad: Uint8Array,
  bytes: Uint8Array,
): Promise<void> {
  await expect(collect(cipher.open(aad, inPieces(bytes, 4096)))).rejects.toBeInstanceOf(
    OriginalUnreadable,
  );
}

describe("createBlobCipher round trip and sealed form", () => {
  it("round-trips empty, small, frame-aligned and multi-frame plaintext", async () => {
    const cipher = createBlobCipher(keyring());
    for (const size of [0, 1, 1000, FRAME, FRAME + 1, 3 * FRAME + 17]) {
      const plain = randomBytes(size);
      const sealedBytes = await sealed(cipher, plain);
      expect(await collect(cipher.open(AAD, inPieces(sealedBytes, 1000)))).toEqual(plain);
    }
  });

  it("reports the exact sealed length it produces", async () => {
    const cipher = createBlobCipher(keyring("key-a"));
    for (const size of [0, 5, FRAME, 2 * FRAME + 3]) {
      const sealedBytes = await sealed(cipher, randomBytes(size));
      expect(sealedBytes.length).toBe(cipher.sealedLength(size));
    }
  });

  it("does not expose plaintext bytes and differs on every seal", async () => {
    const cipher = createBlobCipher(keyring());
    const plain = Buffer.from("secret syllabus text ".repeat(200));
    const first = await sealed(cipher, plain);
    const second = await sealed(cipher, plain);
    expect(first.includes(Buffer.from("secret syllabus"))).toBe(false);
    expect(first.equals(second)).toBe(false);
  });
});

describe("createBlobCipher keys and associated data", () => {
  it("opens with a key that is no longer active when the keyring still holds it", async () => {
    const both = keyring("k2", ["k1", "k2"]);
    const old = buildKeyring(new Map([["k1", both.keys.get("k1") ?? Buffer.alloc(0)]]), "k1");
    const plain = randomBytes(300);
    const sealedBytes = await sealed(createBlobCipher(old), plain);
    expect(await collect(createBlobCipher(both).open(AAD, inPieces(sealedBytes, 64)))).toEqual(
      plain,
    );
  });

  it("refuses when the header names a key the keyring lacks", async () => {
    const sealedBytes = await sealed(createBlobCipher(keyring("k1")), randomBytes(10));
    await openFails(createBlobCipher(keyring("k9")), AAD, sealedBytes);
  });

  it("fails when the owner or material in the AAD differs", async () => {
    const ring = keyring();
    const sealedBytes = await sealed(createBlobCipher(ring), randomBytes(500));
    await openFails(createBlobCipher(ring), originalAad("owner-2", "material-1"), sealedBytes);
    await openFails(createBlobCipher(ring), originalAad("owner-1", "material-2"), sealedBytes);
  });
});

describe("createBlobCipher tampering", () => {
  it("fails on a flipped byte anywhere in the stream", async () => {
    const ring = keyring();
    const cipher = createBlobCipher(ring);
    const sealedBytes = await sealed(cipher, randomBytes(2 * FRAME + 100));
    for (const offset of [0, 3, 40, 200, FRAME, sealedBytes.length - 1]) {
      const tampered = Buffer.from(sealedBytes);
      tampered[offset] = (tampered[offset] ?? 0) ^ 0x01;
      await openFails(cipher, AAD, tampered);
    }
  });

  it("fails when the stream is truncated, including after a whole frame", async () => {
    const cipher = createBlobCipher(keyring());
    const sealedBytes = await sealed(cipher, randomBytes(2 * FRAME + 100));
    await openFails(cipher, AAD, sealedBytes.subarray(0, sealedBytes.length - 1));
    await openFails(cipher, AAD, sealedBytes.subarray(0, 30));
    await openFails(cipher, AAD, sealedBytes.subarray(0, 2 + 2 + 8 + 5 + FRAME + 16));
  });

  it("fails when frames are reordered or a frame is dropped from the middle", async () => {
    const cipher = createBlobCipher(keyring());
    const headerLength = 2 + 2 + 8;
    const frameLength = 5 + FRAME + 16;
    const plain = randomBytes(3 * FRAME + 10);
    const sealedBytes = await sealed(cipher, plain);
    const header = sealedBytes.subarray(0, headerLength);
    const first = sealedBytes.subarray(headerLength, headerLength + frameLength);
    const second = sealedBytes.subarray(headerLength + frameLength, headerLength + 2 * frameLength);
    const rest = sealedBytes.subarray(headerLength + 2 * frameLength);
    await openFails(cipher, AAD, Buffer.concat([header, second, first, rest]));
    await openFails(cipher, AAD, Buffer.concat([header, first, rest]));
  });
});

describe("createBlobCipher framing", () => {
  it("fails when a non-final frame is presented as the final one", async () => {
    const ring = keyring();
    const cipher = createBlobCipher(ring);
    const sealedBytes = await sealed(cipher, randomBytes(FRAME + 50));
    const headerLength = 2 + 2 + 8;
    const frameLength = 5 + FRAME + 16;
    const copy = Buffer.from(sealedBytes);
    // The first frame's flag byte becomes final; the trailing data then follows a frame that claims to end the object.
    copy[headerLength] = 1;
    await openFails(cipher, AAD, copy.subarray(0, headerLength + frameLength));
    await openFails(cipher, AAD, copy);
  });

  it("fails when bytes follow the final frame", async () => {
    const cipher = createBlobCipher(keyring());
    const sealedBytes = await sealed(cipher, randomBytes(100));
    await openFails(cipher, AAD, Buffer.concat([sealedBytes, Buffer.from([0x00])]));
  });

  it("rejects an unsupported format version", async () => {
    const cipher = createBlobCipher(keyring());
    const sealedBytes = await sealed(cipher, randomBytes(100));
    const copy = Buffer.from(sealedBytes);
    copy[0] = 2;
    await openFails(cipher, AAD, copy);
  });
});
