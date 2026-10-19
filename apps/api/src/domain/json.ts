export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonRecord = { [key: string]: JsonValue };

/** Converts a validated request object into a JSON record. Drops `undefined` members. */
export function toJsonRecord(input: Readonly<Record<string, unknown>>): JsonRecord {
  return JSON.parse(JSON.stringify(input)) as JsonRecord;
}
