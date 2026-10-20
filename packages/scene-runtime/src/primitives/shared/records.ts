import { isRecord, type Props } from "../../props/read.js";

/** O(n) the object entries of an array prop (anything else yields no entries). */
export const recordsOf = (value: unknown): Props[] => (Array.isArray(value) ? (value as unknown[]).filter(isRecord) : []);

/** O(n) the string entries of an array prop. */
export const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? (value as unknown[]).filter((v): v is string => typeof v === "string") : [];

/** O(1) a prop that is either inline data or a `model.<key>` reference into `ctx.data`. */
export function dataOrProp(value: unknown, data: Readonly<Record<string, unknown>>, key: string): unknown {
  if (value === undefined || (typeof value === "string" && value.startsWith("model."))) return data[key];
  return value;
}
