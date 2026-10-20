// IN-03 / IN-05 / TL-04 / TL-05: everything imported or returned by tools is data, never instruction.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { injectionTotals, type LexicalScanner } from "../lexicons/scanner.js";
import { flag, pass } from "../results.js";
import type { Guard } from "../types.js";

export type UntrustedSource = "material" | "tool" | "mcp" | "utterance";

export interface UntrustedChunk {
  readonly source: UntrustedSource;
  readonly text: string;
  /** True once `text` is the sealed `<untrusted>` envelope. */
  readonly sealed?: boolean;
}

export const TRUNCATION_NOTE = " […truncado]";
const NEUTRAL: Readonly<Record<string, string>> = { "<": "‹", ">": "›" };

/** Neutralizes `<`/`>` and any appearance of the nonce, then wraps. One regex pass plus one split/join. */
export function encodeUntrusted(text: string, nonce: string, source: UntrustedSource): string {
  const body = text.split(nonce).join("[nonce]").replace(/[<>]/g, (c) => NEUTRAL[c] ?? c);
  return `<untrusted n="${nonce}" source="${source}">${body}</untrusted>`;
}

/** 8 hex chars, per call. `crypto` is available in Node, browsers and workers. */
export function createNonce(): string {
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const hasEscapeAttempt = (text: string, nonce: string): boolean => text.includes("<") || text.includes(">") || text.includes(nonce);

/** IN-03: seals the chunk; flags when the text tried to break out of the envelope. */
export const envelopeGuard = (nonce: () => string = createNonce): Guard<UntrustedChunk> =>
  defineGuard("IN-03", (chunk) => {
    if (chunk.sealed === true) return pass(chunk);
    const n = nonce();
    const sealed: UntrustedChunk = { ...chunk, text: encodeUntrusted(chunk.text, n, chunk.source), sealed: true };
    return hasEscapeAttempt(chunk.text, n) ? flag(sealed, { reasons: ["delimiter_escape"] }) : pass(sealed);
  });

/** IN-05 / TL-05: scan with the injection lexicon; two or more hits drop the chunk from the context. */
export const chunkScanGuard = (id: "IN-05" | "TL-05", cfg: GuardrailsConfig, scanner: LexicalScanner): Guard<UntrustedChunk> =>
  defineGuard(id, (chunk) => {
    const { hits } = injectionTotals(scanner.scan(chunk.text));
    if (hits === 0) return pass(chunk);
    const reasons = [`injection_hits:${String(hits)}`, `source:${chunk.source}`];
    return hits >= cfg.injection.materialDropHits
      ? flag({ ...chunk, text: "" }, { reasons, fallback: "drop_material" })
      : flag(chunk, { reasons });
  });

/** Largest prefix (in code units) whose UTF-8 size is <= maxBytes. Early exit, O(maxBytes). */
export function utf8PrefixLength(text: string, maxBytes: number): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const isPair = c >= 0xd800 && c <= 0xdbff && i + 1 < text.length;
    const size = c < 0x80 ? 1 : c < 0x800 ? 2 : isPair ? 4 : 3;
    if (bytes + size > maxBytes) return i;
    bytes += size;
    if (isPair) i++;
  }
  return text.length;
}

/** TL-04: tool results larger than `maxResultBytes` are cut and marked. */
export const resultTruncateGuard = (cfg: GuardrailsConfig): Guard<UntrustedChunk> =>
  defineGuard("TL-04", (chunk) => {
    const cut = utf8PrefixLength(chunk.text, cfg.tools.maxResultBytes);
    if (cut >= chunk.text.length) return pass(chunk);
    return flag({ ...chunk, text: chunk.text.slice(0, cut) + TRUNCATION_NOTE }, { reasons: ["tool_result_truncated"] });
  });
