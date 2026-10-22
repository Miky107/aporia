// Defensive readers for untyped JSON (specs and tool results arrive as `unknown`).

export type Rec = Record<string, unknown>;

export const isRecord = (v: unknown): v is Rec =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** `v[key]` when it is a record, else an empty record. */
export const recordAt = (v: unknown, key: string): Rec =>
  isRecord(v) && isRecord(v[key]) ? v[key] : {};

/** `v[key]` when it is an array, else an empty array. */
export const listAt = (v: unknown, key: string): readonly unknown[] =>
  isRecord(v) && Array.isArray(v[key]) ? v[key] : [];

export const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

export const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
