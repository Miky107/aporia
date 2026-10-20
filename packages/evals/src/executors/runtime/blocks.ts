import { createHash } from "node:crypto";
import type { AssembledContext, ContextBlock } from "@aporia/model-runtime";
import { dump } from "./access";

/** Builds a context block; empty text is dropped by `assemble`. */
function blockOf(id: string, text: string, priority: number): ContextBlock {
  return {
    id,
    text,
    priority,
    chars: text.length,
    hash: createHash("sha256").update(text).digest("hex"),
    eventIds: [],
    nodeIds: [],
  };
}

/** Turns `{ blockId: value }` into an assembled context; values that are not strings are dumped as JSON. */
export function assemble(entries: Readonly<Record<string, unknown>>): AssembledContext {
  const blocks = Object.entries(entries)
    .map(([id, value]) => [id, typeof value === "string" ? value : dump(value)] as const)
    .filter(([, text]) => text !== "")
    .map(([id, text], index) => blockOf(id, text, 100 - index));
  return { blocks };
}
