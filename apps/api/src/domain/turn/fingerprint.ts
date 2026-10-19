import { isRecord, type PlainRecord } from "../guards.js";

/**
 * Canonical JSON: object keys sorted, `undefined` members dropped.
 * Two request bodies with the same meaning produce the same string.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value));
}

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item: unknown) => normalize(item));
  if (isRecord(value)) return normalizeRecord(value);
  return value;
}

function normalizeRecord(record: PlainRecord): Record<string, unknown> {
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => [key, normalize(record[key])]),
  );
}
