import { createHash } from "node:crypto";
import type { Sha256Hex } from "../domain/ids.js";

function canonicalizeObject(value: Record<string, unknown>): string {
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(",")}}`;
}

/** RFC 8785 style canonical JSON: sorted keys, no whitespace, `undefined` members dropped. */
export function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonicalize(v)).join(",")}]`;
  if (value !== null && typeof value === "object") return canonicalizeObject(value as Record<string, unknown>);
  return value === undefined ? "null" : JSON.stringify(value);
}

export function sha256Hex(text: string): Sha256Hex {
  return createHash("sha256").update(text).digest("hex");
}

export const hashOf = (value: unknown): Sha256Hex => sha256Hex(canonicalize(value));
