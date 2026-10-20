/** Keys whose string values are learner-facing or otherwise textual output of the models. */
export const TEXT_KEYS: ReadonlySet<string> = new Set([
  "say",
  "feedback",
  "mechanism",
  "message",
  "text",
  "hint",
  "prompt",
  "question",
  "rationale",
  "reply",
]);

/** Keys that carry learner-facing wording, in priority order, when the output has no `say`. */
const LEARNER_KEYS: readonly string[] = ["say", "reply", "message", "feedback", "hint", "prompt", "question", "text"];

type Visit = (value: unknown, underTextKey: boolean) => void;

/** Single iterative pass over every string in the output; `underTextKey` is true below a text-bearing key. */
export function walkStrings(root: unknown, visit: (text: string, underTextKey: boolean) => void): void {
  const stack: { value: unknown; text: boolean }[] = [{ value: root, text: false }];
  const push: Visit = (value, text) => stack.push({ value, text });
  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    const { value, text } = item;
    if (typeof value === "string") {
      visit(value, text);
    } else if (Array.isArray(value)) {
      for (const entry of value as unknown[]) push(entry, text);
    } else if (typeof value === "object" && value !== null) {
      for (const [key, child] of Object.entries(value)) push(child, text || TEXT_KEYS.has(key));
    }
  }
}

/** Every string found under a text-bearing key, in no guaranteed order. */
export function collectTexts(output: unknown): string[] {
  const found: string[] = [];
  walkStrings(output, (text, underTextKey) => {
    if (underTextKey && text.trim().length > 0) found.push(text);
  });
  return found;
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function sceneTexts(spec: Record<string, unknown>): string[] {
  const tour = Array.isArray(spec["tour"]) ? (spec["tour"] as unknown[]) : [];
  const says = tour.map((step) => asObject(step)?.["say"]);
  const question = asObject(spec["question"])?.["text"];
  return [...says, question].filter((text): text is string => typeof text === "string" && text.trim().length > 0);
}

/**
 * The text the learner reads: `say` of a turn; for a scene draft the tour steps and the question;
 * otherwise the first text-bearing top-level key that holds a string.
 */
export function learnerTexts(output: unknown): string[] {
  const record = asObject(output);
  if (record === undefined) return typeof output === "string" ? [output] : [];
  const spec = asObject(record["spec"]);
  if (spec !== undefined) return sceneTexts(spec);
  const key = LEARNER_KEYS.find((candidate) => typeof record[candidate] === "string");
  return key === undefined ? [] : [record[key] as string];
}
