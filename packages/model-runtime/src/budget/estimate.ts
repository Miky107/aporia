import type { ModelRequest } from "../domain/request.js";

/** O(blocks): lengths are O(1); chars/3 is pessimistic for Spanish. */
export function estimateInputTokens(req: ModelRequest, charsPerToken: number): number {
  const chars =
    req.system.reduce((n, b) => n + b.text.length, 0) +
    req.messages.reduce((n, m) => n + m.text.length, 0) +
    (req.output.kind === "json" ? JSON.stringify(req.output.schema).length : 0);
  return Math.ceil(chars / charsPerToken);
}
