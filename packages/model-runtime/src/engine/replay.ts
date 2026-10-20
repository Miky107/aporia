import type { RuntimeEvent } from "../domain/events.js";
import type { TaskOutput } from "../registry/tasks.js";
import type { ReplayEvent } from "../ports/stores.js";

/** Re-validates a stored output against the current schema; `undefined` means "treat as a miss". */
export function reuseOutput<O>(output: TaskOutput<O>, stored: unknown): { readonly value: O } | undefined {
  if (output.kind === "text") return typeof stored === "string" ? { value: stored as O } : undefined;
  const checked = output.schema.safeParse(stored);
  return checked.success ? { value: checked.data } : undefined;
}

export const replayEvents = (events: readonly ReplayEvent[]): readonly RuntimeEvent<never>[] => events;
