import type { SealedVector } from "../../ports/materials-store.js";

/**
 * Structural subset of FieldCipher (packages/db/src/crypto/field-cipher.ts). Kept structural because the database
 * package does not export that type from its root, and the application layer should not reach into it.
 */
export interface SealCipher {
  encrypt(
    learnerId: string,
    plaintext: string,
  ): Promise<{ keyVersion: number; ciphertext: string }>;
  decrypt(learnerId: string, field: { keyVersion: number; ciphertext: string }): Promise<string>;
}

const BYTES_PER_FLOAT = 4;
// Standard base64 with padding, which is what Buffer produces.
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

/** Cosine similarity. Returns 0 when either vector has zero norm. */
export function cosine(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new RangeError(
      `cannot compare vectors of ${String(a.length)} and ${String(b.length)} dimensions`,
    );
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / Math.sqrt(normA * normB);
}

/** Base64 of the vector as little-endian float32 bytes, independent of the host byte order. */
export function encodeVector(vector: Float32Array): string {
  const bytes = new Uint8Array(vector.length * BYTES_PER_FLOAT);
  const view = new DataView(bytes.buffer);
  vector.forEach((value, i) => {
    view.setFloat32(i * BYTES_PER_FLOAT, value, true);
  });
  return Buffer.from(bytes).toString("base64");
}

/** Inverse of encodeVector. Throws when the input is not base64 or does not hold whole float32 values. */
export function decodeVector(encoded: string): Float32Array {
  if (!BASE64.test(encoded)) {
    throw new RangeError("encoded vector is not valid base64");
  }
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length % BYTES_PER_FLOAT !== 0) {
    throw new RangeError(
      `encoded vector is ${String(bytes.length)} bytes, not a multiple of ${String(BYTES_PER_FLOAT)}`,
    );
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Float32Array.from({ length: bytes.length / BYTES_PER_FLOAT }, (_, i) =>
    view.getFloat32(i * BYTES_PER_FLOAT, true),
  );
}

/** Seals a vector under the learner's key. The store only ever sees the ciphertext and the model id. */
export async function sealVector(
  cipher: SealCipher,
  learnerId: string,
  vector: Float32Array,
  model: string,
): Promise<SealedVector> {
  if (vector.length === 0) {
    throw new RangeError("cannot seal an empty vector");
  }
  const sealed = await cipher.encrypt(learnerId, encodeVector(vector));
  return { keyVersion: sealed.keyVersion, ciphertext: sealed.ciphertext, model };
}

/**
 * Opens a sealed vector. The sealed record carries no width, so the caller passes the expected dimension (normally
 * the EmbeddingModel's). Rejects when the decrypted vector is empty or, if given, has another length.
 */
export async function openVector(
  cipher: SealCipher,
  learnerId: string,
  sealed: SealedVector,
  dimensions?: number,
): Promise<Float32Array> {
  const plaintext = await cipher.decrypt(learnerId, {
    keyVersion: sealed.keyVersion,
    ciphertext: sealed.ciphertext,
  });
  const vector = decodeVector(plaintext);
  if (vector.length === 0) {
    throw new RangeError("sealed vector decrypted to zero dimensions");
  }
  if (dimensions !== undefined && vector.length !== dimensions) {
    throw new RangeError(
      `sealed vector has ${String(vector.length)} dimensions, expected ${String(dimensions)}`,
    );
  }
  return vector;
}
