import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Keyring } from "./keyring.js";

/*
 * Envelope format, version 1: `v1.<keyId>.<nonce>.<ciphertext>.<tag>`
 *   keyId       the key that sealed the value, [A-Za-z0-9_-]{1,64}
 *   nonce       12 random bytes drawn for every seal, base64url
 *   ciphertext  AES-256-GCM output, base64url (same length as the plaintext)
 *   tag         the 16-byte GCM authentication tag, base64url
 * The additional authenticated data (AAD) is not stored. The caller supplies it on both sides, so a value sealed
 * for one owner and provider cannot be opened as another.
 */
export const ENVELOPE_VERSION = "v1";
const CIPHER = "aes-256-gcm";
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const KEY_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const BASE64URL = /^[A-Za-z0-9_-]*$/u;

export interface ParsedEnvelope {
  readonly keyId: string;
  readonly nonce: Buffer;
  readonly body: Buffer;
  readonly tag: Buffer;
}

/** Malformed, unknown-key and failed-authentication envelopes. Messages never carry plaintext or key material. */
export class EnvelopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvelopeError";
  }
}

const malformed = (): EnvelopeError => new EnvelopeError("malformed credential envelope");

function fieldBytes(text: string, length?: number): Buffer {
  if (!BASE64URL.test(text)) throw malformed();
  const bytes = Buffer.from(text, "base64url");
  if (length !== undefined && bytes.length !== length) throw malformed();
  return bytes;
}

/** Splits an envelope into its parts without opening it. Throws EnvelopeError when the shape is wrong. */
export function parseEnvelope(envelope: string): ParsedEnvelope {
  const [version, keyId = "", nonce = "", body = "", tag = "", ...extra] = envelope.split(".");
  if (version !== ENVELOPE_VERSION || extra.length > 0 || !KEY_ID.test(keyId)) throw malformed();
  return {
    keyId,
    nonce: fieldBytes(nonce, NONCE_BYTES),
    body: fieldBytes(body),
    tag: fieldBytes(tag, TAG_BYTES),
  };
}

/** Seals `plaintext` under the keyring's active key with a fresh nonce. */
export function sealEnvelope(keyring: Keyring, aad: Uint8Array, plaintext: Uint8Array): string {
  const key = keyring.keys.get(keyring.activeKeyId);
  if (key === undefined) throw new EnvelopeError("the active vault key is not in the keyring");
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(CIPHER, key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad);
  const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    ENVELOPE_VERSION,
    keyring.activeKeyId,
    nonce.toString("base64url"),
    body.toString("base64url"),
    tag.toString("base64url"),
  ].join(".");
}

/** Opens an envelope with whichever key of the keyring it names. Any key, AAD or byte change fails. */
export function openEnvelope(keyring: Keyring, aad: Uint8Array, envelope: string): Buffer {
  const parsed = parseEnvelope(envelope);
  const key = keyring.keys.get(parsed.keyId);
  if (key === undefined)
    throw new EnvelopeError(
      "credential envelope was sealed under a key that is not in the keyring",
    );
  const decipher = createDecipheriv(CIPHER, key, parsed.nonce, { authTagLength: TAG_BYTES });
  decipher.setAAD(aad);
  decipher.setAuthTag(parsed.tag);
  try {
    return Buffer.concat([decipher.update(parsed.body), decipher.final()]);
  } catch {
    throw new EnvelopeError("credential envelope failed authentication");
  }
}
