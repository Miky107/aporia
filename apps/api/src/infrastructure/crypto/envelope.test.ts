import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { EnvelopeError, openEnvelope, parseEnvelope, sealEnvelope } from "./envelope.js";
import type { Keyring } from "./keyring.js";

const AAD = Buffer.from("owner-1|openai", "utf8");
const PLAINTEXT = Buffer.from("sk-test-plaintext-0001", "utf8");

function ring(activeKeyId: string, ids: readonly string[] = [activeKeyId]): Keyring {
  return { activeKeyId, keys: new Map(ids.map((id) => [id, randomBytes(32)] as const)) };
}

function withPart(envelope: string, index: number, value: string): string {
  const parts = envelope.split(".");
  parts[index] = value;
  return parts.join(".");
}

function flipFirstByte(bytes: Buffer): Buffer {
  const flipped = Buffer.from(bytes);
  flipped[0] = (flipped[0] ?? 0) ^ 0x01;
  return flipped;
}

describe("seal and open", () => {
  it("round-trips the plaintext with the same AAD", () => {
    const keys = ring("k1");
    const sealed = sealEnvelope(keys, AAD, PLAINTEXT);
    expect(openEnvelope(keys, AAD, sealed).equals(PLAINTEXT)).toBe(true);
  });

  it("writes the five-part v1 layout with the active key id, a 12-byte nonce and a 16-byte tag", () => {
    const sealed = sealEnvelope(ring("k1"), AAD, PLAINTEXT);
    const parsed = parseEnvelope(sealed);
    expect(sealed.split(".")).toHaveLength(5);
    expect(sealed.startsWith("v1.k1.")).toBe(true);
    expect(parsed.nonce).toHaveLength(12);
    expect(parsed.tag).toHaveLength(16);
    expect(parsed.body).toHaveLength(PLAINTEXT.length);
  });

  it("draws a fresh nonce for every seal of the same plaintext", () => {
    const keys = ring("k1");
    const first = sealEnvelope(keys, AAD, PLAINTEXT);
    const second = sealEnvelope(keys, AAD, PLAINTEXT);
    expect(first).not.toBe(second);
    expect(parseEnvelope(first).nonce.equals(parseEnvelope(second).nonce)).toBe(false);
  });

  it("does not contain the plaintext in the envelope text", () => {
    const sealed = sealEnvelope(ring("k1"), AAD, PLAINTEXT);
    expect(sealed).not.toContain(PLAINTEXT.toString("utf8"));
    expect(sealed).not.toContain(PLAINTEXT.toString("base64url"));
  });

  it("refuses to open under a different AAD, so a value cannot move between owners or providers", () => {
    const keys = ring("k1");
    const sealed = sealEnvelope(keys, AAD, PLAINTEXT);
    expect(() => openEnvelope(keys, Buffer.from("owner-2|openai", "utf8"), sealed)).toThrow(
      EnvelopeError,
    );
    expect(() => openEnvelope(keys, Buffer.from("owner-1|anthropic", "utf8"), sealed)).toThrow(
      /failed authentication/,
    );
  });
});

describe("tampering and rotation", () => {
  it("detects a changed ciphertext byte", () => {
    const keys = ring("k1");
    const sealed = sealEnvelope(keys, AAD, PLAINTEXT);
    const body = parseEnvelope(sealed).body;
    const tampered = withPart(sealed, 3, flipFirstByte(body).toString("base64url"));
    expect(() => openEnvelope(keys, AAD, tampered)).toThrow(/failed authentication/);
  });

  it("detects a changed authentication tag byte", () => {
    const keys = ring("k1");
    const sealed = sealEnvelope(keys, AAD, PLAINTEXT);
    const tag = parseEnvelope(sealed).tag;
    const tampered = withPart(sealed, 4, flipFirstByte(tag).toString("base64url"));
    expect(() => openEnvelope(keys, AAD, tampered)).toThrow(/failed authentication/);
  });

  it("opens an older envelope after rotation, because every key in the ring still opens", () => {
    const oldKeys = ring("k1");
    const k1 = oldKeys.keys.get("k1") ?? Buffer.alloc(0);
    const k2 = randomBytes(32);
    const sealedWithOld = sealEnvelope(oldKeys, AAD, PLAINTEXT);
    const rotated: Keyring = {
      activeKeyId: "k2",
      keys: new Map([
        ["k1", k1],
        ["k2", k2],
      ]),
    };
    expect(openEnvelope(rotated, AAD, sealedWithOld).equals(PLAINTEXT)).toBe(true);
    expect(parseEnvelope(sealEnvelope(rotated, AAD, PLAINTEXT)).keyId).toBe("k2");
  });

  it("names a key that is missing from the ring without echoing key material", () => {
    const sealed = sealEnvelope(ring("k1"), AAD, PLAINTEXT);
    expect(() => openEnvelope(ring("k2"), AAD, sealed)).toThrow(/not in the keyring/);
  });

  it("refuses to seal when the active key id is not in the ring", () => {
    const broken: Keyring = { activeKeyId: "missing", keys: new Map([["k1", randomBytes(32)]]) };
    expect(() => sealEnvelope(broken, AAD, PLAINTEXT)).toThrow(
      /active vault key is not in the keyring/,
    );
  });
});

describe("parseEnvelope rejects malformed input", () => {
  const sealed = sealEnvelope(ring("k1"), AAD, PLAINTEXT);

  it.each([
    ["an unknown version", withPart(sealed, 0, "v2")],
    ["too few parts", sealed.split(".").slice(0, 4).join(".")],
    ["too many parts", `${sealed}.AAAA`],
    ["an invalid key id", withPart(sealed, 1, "bad/id")],
    ["a nonce of the wrong length", withPart(sealed, 2, randomBytes(11).toString("base64url"))],
    ["a tag of the wrong length", withPart(sealed, 4, randomBytes(15).toString("base64url"))],
    ["characters outside base64url", withPart(sealed, 3, "ab+c")],
    ["an empty string", ""],
  ])("%s", (_label, envelope) => {
    expect(() => parseEnvelope(envelope)).toThrow(EnvelopeError);
    expect(() => parseEnvelope(envelope)).toThrow(/malformed credential envelope/);
  });
});
