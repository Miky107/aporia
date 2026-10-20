import type { ExecMeta } from "../../domain/exec";
import type { Cassette } from "./schema";

/** Credential shapes that must never reach a cassette: provider keys, bearer tokens, key=value secrets. */
export const SECRET_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/g,
  /\b(?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?[^\s"',}]{8,}/gi,
];

export const REDACTED = "[REDACTED]";

export const scrubString = (text: string): string => SECRET_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, REDACTED), text);

/** Deep scrub of every string in a JSON-like value. */
export function scrub(value: unknown): unknown {
  if (typeof value === "string") {
    return scrubString(value);
  }
  if (Array.isArray(value)) {
    return (value as unknown[]).map(scrub);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v)]));
  }
  return value;
}

/** Allowlist projection: `source` is dropped (replay sets its own) and anything unknown never copies over. */
export function metaForCassette(meta: ExecMeta): Cassette["meta"] {
  return {
    providerProfile: meta.providerProfile,
    modelId: meta.modelId,
    promptVersion: meta.promptVersion,
    templateHash: meta.templateHash,
    structuredTier: meta.structuredTier,
    repaired: meta.repaired,
    usage: { inputTokens: meta.usage.inputTokens, outputTokens: meta.usage.outputTokens },
    costMicroUsd: meta.costMicroUsd,
    latencyMs: meta.latencyMs,
    ttftMs: meta.ttftMs,
  };
}
