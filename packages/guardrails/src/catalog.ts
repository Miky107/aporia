// Declarative guard catalog: single source for the inventory (id -> stage), checked against the kit by tests.
export type Stage = "input" | "context" | "output" | "stream" | "tool" | "ops" | "privacy";

export interface CatalogEntry {
  readonly id: string;
  readonly stage: Stage;
  readonly what: string;
}

export const GUARD_CATALOG: readonly CatalogEntry[] = [
  { id: "IN-01", stage: "input", what: "body size limit" },
  { id: "IN-02", stage: "input", what: "truncate utterance, keep tail" },
  { id: "IN-04", stage: "input", what: "prompt-injection score" },
  { id: "IN-06", stage: "input", what: "jailbreak / role override" },
  { id: "IN-07", stage: "input", what: "self-harm -> crisis (pinned)" },
  { id: "IN-08", stage: "input", what: "harmful request -> redirect" },
  { id: "IN-09", stage: "input", what: "off-topic streak" },
  { id: "IN-10", stage: "input", what: "language switch" },
  { id: "IN-11", stage: "input", what: "low STT confidence" },
  { id: "IN-12", stage: "input", what: "PII redaction of the turn" },
  { id: "PED-05", stage: "input", what: "hedge caps interpretation confidence" },
  { id: "PED-07", stage: "input", what: "interpretation span must exist" },
  { id: "IN-03", stage: "context", what: "untrusted-content envelope with nonce" },
  { id: "IN-05", stage: "context", what: "material chunk injection scan" },
  { id: "OUT-01", stage: "output", what: "structured output extraction + schema" },
  { id: "OUT-02", stage: "output", what: "strip <think> reasoning" },
  { id: "OUT-03", stage: "output", what: "scene validity (core validator)" },
  { id: "OUT-08", stage: "output", what: "dangling [[fig:id]] marks" },
  { id: "OUT-08.scene", stage: "output", what: "dangling scene references" },
  { id: "OUT-09", stage: "output", what: "answer leak in text (pinned)" },
  { id: "OUT-09.scene", stage: "output", what: "answer leak in scene + readouts" },
  { id: "OUT-10", stage: "output", what: "verdict language" },
  { id: "OUT-10.length", stage: "output", what: "tutor text length" },
  { id: "OUT-10.questions", stage: "output", what: "at most one question" },
  { id: "OUT-11", stage: "output", what: "output language" },
  { id: "OUT-12", stage: "output", what: "scene text bounds" },
  { id: "OUT-02.stream", stage: "stream", what: "strip <think> across chunks" },
  { id: "OUT-09.stream", stage: "stream", what: "answer leak across chunks (pinned)" },
  { id: "OUT-10.stream", stage: "stream", what: "verdict language across chunks" },
  { id: "OP-03.stream", stage: "stream", what: "output character cap" },
  { id: "TL-01", stage: "tool", what: "tool allowlist per task" },
  { id: "TL-02", stage: "tool", what: "tool argument schema" },
  { id: "TL-03", stage: "tool", what: "base URL / SSRF" },
  { id: "TL-04", stage: "tool", what: "tool result size cap" },
  { id: "TL-05", stage: "tool", what: "tool result injection scan" },
  { id: "TL-06", stage: "tool", what: "MCP server policy" },
  { id: "OP-01", stage: "ops", what: "turn budget" },
  { id: "OP-02", stage: "ops", what: "session/day/global budget" },
  { id: "OP-05", stage: "ops", what: "AI-call and repair limits" },
  { id: "OP-06", stage: "ops", what: "concurrency" },
  { id: "OP-07", stage: "ops", what: "rate limit" },
  { id: "OP-08", stage: "privacy", what: "fallback never lowers privacy" },
  { id: "PR-01", stage: "privacy", what: "route eligibility" },
  { id: "PR-02", stage: "privacy", what: "trace redaction" },
];
