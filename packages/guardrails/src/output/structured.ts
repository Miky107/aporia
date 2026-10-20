// OUT-01: first balanced JSON object -> Zod -> at most `maxRepairs` repair, then invalid_output.
import type { ZodType } from "zod";
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { extractFirstObject } from "../match/json-extract.js";
import { block, flag, pass } from "../results.js";
import type { Guard, GuardResult } from "../types.js";

export interface RawOutput {
  readonly text: string;
  readonly repairsUsed?: number;
}

const parseJson = (json: string): { readonly ok: true; readonly value: unknown } | { readonly ok: false } => {
  try {
    return { ok: true, value: JSON.parse(json) };
  } catch {
    return { ok: false };
  }
};

/** Reasons carry paths and codes only, never model content. */
function invalid<T>(reasons: readonly string[], used: number, cfg: GuardrailsConfig): GuardResult<T | undefined> {
  return used < cfg.structuredOutput.maxRepairs
    ? flag(undefined, { reasons, fallback: "repair" })
    : block(undefined, { reasons: [...reasons, "invalid_output"], fallback: "text" });
}

export const structuredOutputGuard = <T>(cfg: GuardrailsConfig, schema: ZodType<T>): Guard<RawOutput, T | undefined> =>
  defineGuard("OUT-01", (raw) => {
    const used = raw.repairsUsed ?? 0;
    const extracted = cfg.structuredOutput.extractFirstObject ? extractFirstObject(raw.text) : { json: raw.text, start: 0, end: raw.text.length };
    if (extracted === undefined) return invalid(["no_json"], used, cfg);
    const parsed = parseJson(extracted.json);
    if (!parsed.ok) return invalid(["json_syntax"], used, cfg);
    const checked = schema.safeParse(parsed.value);
    if (!checked.success) return invalid(checked.error.issues.map((i) => `schema:${i.path.join(".")}:${i.code}`), used, cfg);
    const hadProse = extracted.start > 0 || extracted.end < raw.text.trimEnd().length;
    return hadProse ? flag(checked.data, { reasons: ["prose_stripped"] }) : pass(checked.data);
  });
