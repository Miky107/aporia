import { sortKeys } from "../emit/literal.js";
import { sha256 } from "../io/hash.js";
import type { PromptFile } from "./load.js";

export const HASH_PREFIX = "sha256:";

/** LF endings, NFC, trailing whitespace trimmed per line and at the end of the text. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .trimEnd();
}

function normalizeDeep(value: unknown): unknown {
  if (typeof value === "string") return normalizeText(value);
  if (Array.isArray(value)) return value.map(normalizeDeep);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, normalizeDeep(v)]));
}

/** The exact fields that define a prompt's behaviour; anything else (purpose, comments) is not hashed. */
export function hashInput(prompt: PromptFile): unknown {
  return {
    body: prompt.sections ?? prompt.text ?? null,
    inputSchema: prompt.inputSchema?.$ref ?? null,
    outputSchema: prompt.outputSchema?.$ref ?? null,
    run: prompt.run ?? null,
  };
}

/** Canonical form: sorted-key compact JSON of the normalized hash input. */
export function canonicalize(prompt: PromptFile): string {
  return JSON.stringify(sortKeys(normalizeDeep(hashInput(prompt))));
}

export function computeHash(prompt: PromptFile): string {
  return HASH_PREFIX + sha256(canonicalize(prompt));
}
