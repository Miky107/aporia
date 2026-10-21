import type { ModelRequest } from "../../domain/request.js";
import { hashOf } from "../../registry/hash.js";

/** One piece of a request that a live session may or may not have read. `key` is a content hash. */
export interface Part {
  readonly key: string;
  readonly text: string;
}

const part = (identity: readonly unknown[], text: string): Part => ({
  key: hashOf(identity),
  text,
});

/** The request as ordered parts: system blocks first (stable blocks, schema, state, repair), then the messages. */
export function partsOf(req: ModelRequest): readonly Part[] {
  const system = req.system.map((block) => part(["system", block.text], block.text));
  const messages = req.messages.map((message) =>
    part(
      ["message", message.role, message.text],
      message.role === "user" ? message.text : `Previous answer:\n${message.text}`,
    ),
  );
  return [...system, ...messages];
}

export interface Delta {
  readonly text: string;
  readonly keys: readonly string[];
}

const REPEAT_NOTICE =
  "Nothing changed since your last answer. Answer the most recent request again, in the format it asked for.";

/**
 * The parts a session has not delivered yet, in order. Unchanged parts are never resent, so a second turn in the
 * same session carries only what is new. A changed state block is a new part and is sent in full.
 */
export function deltaOf(parts: readonly Part[], delivered: ReadonlySet<string>): Delta {
  const fresh = parts.filter((p) => !delivered.has(p.key));
  if (fresh.length === 0) return { text: REPEAT_NOTICE, keys: [] };
  return { text: fresh.map((p) => p.text).join("\n\n"), keys: fresh.map((p) => p.key) };
}
