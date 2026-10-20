import type { z } from "zod";
import type { JsonPointerPattern } from "../domain/json.js";
import { parsePattern, type ClosedValue } from "../output/incremental-json.js";

const segmentsOf = (pointer: string): readonly string[] =>
  pointer === "" ? [] : pointer.slice(1).split("/").map((s) => s.split("~1").join("/").split("~0").join("~"));

function matches(pattern: readonly string[], pointer: readonly string[]): boolean {
  return pattern.length === pointer.length && pattern.every((seg, i) => seg === "*" || seg === pointer[i]);
}

/** Pre-parses the stream schemas once per attempt; per closed subtree the check is O(patterns × depth). */
export function createPartialValidator(schemas: Readonly<Record<JsonPointerPattern, z.ZodType>> | undefined): (c: ClosedValue) => boolean {
  if (!schemas) return () => true;
  const entries = Object.entries(schemas).map(([pattern, schema]) => ({ parts: parsePattern(pattern), schema }));
  return (closed) => {
    const parts = segmentsOf(closed.pointer);
    const hit = entries.find((e) => matches(e.parts, parts));
    return hit ? hit.schema.safeParse(closed.value).success : true;
  };
}
