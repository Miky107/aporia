import type { FieldCipher } from "./field-cipher";

// Sealed JSON values keep their column type (jsonb): {"$enc":1,"k":<keyVersion>,"ct":"<base64>"}.
export interface Envelope {
  readonly $enc: 1;
  readonly k: number;
  readonly ct: string;
}

export function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return candidate["$enc"] === 1 && typeof candidate["k"] === "number" && typeof candidate["ct"] === "string";
}

export async function seal(
  cipher: FieldCipher,
  learnerId: string,
  value: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (cipher.passthrough) {
    return value;
  }
  const field = await cipher.encrypt(learnerId, JSON.stringify(value));
  const envelope: Envelope = { $enc: 1, k: field.keyVersion, ct: field.ciphertext };
  return { ...envelope };
}

export async function open(
  cipher: FieldCipher,
  learnerId: string,
  value: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!isEnvelope(value)) {
    return value;
  }
  const plaintext = await cipher.decrypt(learnerId, { keyVersion: value.k, ciphertext: value.ct });
  return JSON.parse(plaintext) as Record<string, unknown>;
}
