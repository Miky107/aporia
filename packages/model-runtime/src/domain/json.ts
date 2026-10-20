export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export type JsonSchema = Readonly<Record<string, unknown>>;
/** RFC 6901 pointer pattern where `*` matches exactly one segment, e.g. `/primitives/*`. */
export type JsonPointerPattern = string;
