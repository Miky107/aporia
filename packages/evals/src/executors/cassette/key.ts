import { createHash } from "node:crypto";
import type { TaskInput } from "../../runners/l1/task-executor";

/** Stable JSON: object keys sorted, so semantically equal inputs hash equally. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${(value as unknown[]).map(canonical).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return value === undefined ? "null" : JSON.stringify(value);
}

/** Cassette key: what the model was asked, independent of how the case file is formatted. */
export function cassetteKey(task: TaskInput): string {
  const body = canonical({ task: task.task, input: task.input, context: task.context });
  return createHash("sha256").update(body).digest("hex");
}
