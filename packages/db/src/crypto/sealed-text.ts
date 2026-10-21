import { open, seal } from "./envelope";
import type { FieldCipher } from "./field-cipher";

// Sealed text for text columns (notebook bodies, review prompts and answers). The value goes through the same
// seal()/open() envelope as jsonb payloads, wrapped as {"text": ...} and stored as one JSON string. With the
// passthrough cipher the stored string is the plaintext wrapper, so the column stays readable in development.
export async function sealText(
  cipher: FieldCipher,
  learnerId: string,
  text: string,
): Promise<string> {
  return JSON.stringify(await seal(cipher, learnerId, { text }));
}

export async function openText(
  cipher: FieldCipher,
  learnerId: string,
  stored: string,
): Promise<string> {
  const parsed: unknown = JSON.parse(stored);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TypeError("sealed text is not a JSON object");
  }
  const opened = await open(cipher, learnerId, parsed as Record<string, unknown>);
  const text = opened["text"];
  if (typeof text !== "string") {
    throw new TypeError("sealed text has no string field");
  }
  return text;
}
