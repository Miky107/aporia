import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SealedVector } from "../../ports/materials-store.js";
import {
  cosine,
  decodeVector,
  encodeVector,
  openVector,
  sealVector,
  type SealCipher,
} from "./vectors.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Test cipher: XOR over the UTF-8 bytes with a SHA-256 key per learner. Different learners get unrelated keys, so
// opening with another learner's key yields scrambled bytes, which is what a wrong-key decryption looks like here.
function xorCipher(): SealCipher {
  const apply = (learnerId: string, bytes: Uint8Array): Uint8Array => {
    const key = createHash("sha256").update(`learner:${learnerId}`).digest();
    return bytes.map((byte, i) => byte ^ (key[i % key.length] ?? 0));
  };
  return {
    encrypt: (learnerId, plaintext) =>
      Promise.resolve({
        keyVersion: 1,
        ciphertext: Buffer.from(apply(learnerId, encoder.encode(plaintext))).toString("base64"),
      }),
    decrypt: (learnerId, field) =>
      Promise.resolve(decoder.decode(apply(learnerId, Buffer.from(field.ciphertext, "base64")))),
  };
}

const sample = Float32Array.from([0.5, -1.25, 3.0e-7, 1024]);

describe("cosine", () => {
  it("is 1 for parallel vectors and -1 for opposite ones", () => {
    expect(cosine(Float32Array.from([1, 2, 3]), Float32Array.from([2, 4, 6]))).toBeCloseTo(1, 6);
    expect(cosine(Float32Array.from([1, 0]), Float32Array.from([-1, 0]))).toBeCloseTo(-1, 6);
  });

  it("is 0 for orthogonal vectors", () => {
    expect(cosine(Float32Array.from([1, 0]), Float32Array.from([0, 1]))).toBe(0);
  });

  it("returns 0 when either norm is zero", () => {
    expect(cosine(Float32Array.from([0, 0]), Float32Array.from([1, 2]))).toBe(0);
    expect(cosine(Float32Array.from([1, 2]), Float32Array.from([0, 0]))).toBe(0);
  });

  it("rejects vectors of different widths", () => {
    expect(() => cosine(Float32Array.from([1]), Float32Array.from([1, 2]))).toThrow(RangeError);
  });
});

describe("encodeVector and decodeVector", () => {
  it("round-trips float32 values exactly", () => {
    expect(Array.from(decodeVector(encodeVector(sample)))).toEqual(Array.from(sample));
  });

  it("writes little-endian float32 bytes", () => {
    const bytes = Buffer.from(encodeVector(Float32Array.from([1])), "base64");
    expect(bytes.toString("hex")).toBe("0000803f");
  });

  it("decodes an empty string to an empty vector", () => {
    expect(decodeVector("")).toHaveLength(0);
  });

  it("rejects a byte length that is not a multiple of 4", () => {
    const threeBytes = Buffer.from([1, 2, 3]).toString("base64");
    expect(() => decodeVector(threeBytes)).toThrow(RangeError);
  });

  it("rejects text that is not base64", () => {
    expect(() => decodeVector("not base64!")).toThrow(RangeError);
  });
});

describe("sealVector and openVector", () => {
  it("round-trips a vector for the same learner and keeps the model id", async () => {
    const sealed = await sealVector(xorCipher(), "learner-a", sample, "fake-hash-1024");
    expect(sealed.model).toBe("fake-hash-1024");
    expect(sealed.keyVersion).toBe(1);
    expect(sealed.ciphertext).not.toBe(encodeVector(sample));
    const opened = await openVector(xorCipher(), "learner-a", sealed, sample.length);
    expect(Array.from(opened)).toEqual(Array.from(sample));
  });

  it("rejects when opened for a different learner", async () => {
    const sealed = await sealVector(xorCipher(), "learner-a", sample, "fake-hash-1024");
    await expect(openVector(xorCipher(), "learner-b", sealed)).rejects.toThrow(RangeError);
  });

  it("rejects a decrypted length that differs from the expected dimension", async () => {
    const sealed = await sealVector(xorCipher(), "learner-a", sample, "fake-hash-1024");
    await expect(openVector(xorCipher(), "learner-a", sealed, 8)).rejects.toThrow(/expected 8/u);
  });

  it("refuses to seal an empty vector", async () => {
    await expect(sealVector(xorCipher(), "learner-a", new Float32Array(0), "m")).rejects.toThrow(
      RangeError,
    );
  });

  it("rejects a sealed record that decrypts to an empty vector", async () => {
    const empty: SealedVector = {
      keyVersion: 1,
      ciphertext: Buffer.from("", "utf8").toString("base64"),
      model: "m",
    };
    await expect(openVector(xorCipher(), "learner-a", empty)).rejects.toThrow(RangeError);
  });
});
