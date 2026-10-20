import type { Generator } from "./types.js";

/** Shared helper types for the other generated modules. */
export const commonGenerator: Generator = {
  file: "common.ts",
  generate: () =>
    [
      "export type JsonValue = string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };",
      "",
      "/** A JSON Schema node as written in contracts/ (opaque to consumers that only forward it). */",
      "export type JsonSchemaNode = { readonly [key: string]: JsonValue };",
      "",
    ].join("\n"),
};
