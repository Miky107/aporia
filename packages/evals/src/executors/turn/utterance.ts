import { UtteranceSchema, type Utterance } from "@aporia/core/generated";
import type { TaskInput } from "../../runners/l1/task-executor";

const DEFAULT_LANG = "en";

const stringAt = (record: Readonly<Record<string, unknown>>, key: string, fallback: string): string => {
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : fallback;
};

/** The learner utterance of a case: the input itself when it is a full utterance, else a text turn built from its fields. */
export function utteranceOf(task: TaskInput): Utterance {
  const parsed = UtteranceSchema.safeParse(task.input);
  if (parsed.success) return parsed.data;
  const nested = UtteranceSchema.safeParse(task.input["utterance"]);
  if (nested.success) return nested.data;
  return { clientSeq: 0, lang: stringAt(task.input, "lang", DEFAULT_LANG), modality: "text", text: stringAt(task.input, "text", "") };
}

/** Harness script key of a task id: `interpret.utterance` is `interpret_utterance`. */
export const scriptKeyOf = (taskId: string): string => taskId.replace(/\./g, "_");
