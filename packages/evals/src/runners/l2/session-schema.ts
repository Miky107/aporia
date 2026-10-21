import { z } from "zod";
import { IMPLEMENTED_GRADER_IDS } from "../../graders/ids";

const SESSION_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

/** Graders a session turn may use; schema is excluded because a turn view has no output schema of its own. */
const TURN_GRADERS = IMPLEMENTED_GRADER_IDS.filter((id) => id !== "schema");

/** Task keys the scripted runtime can answer (the tutor's model tasks). */
export const SCRIPT_TASKS = [
  "interpret_utterance",
  "plan_turn",
  "compose_scene",
  "explain_mechanism",
  "summarize_thread",
  "assess_justification",
] as const;

/** One scripted model reply: the JSON the task returns, optionally after a virtual delay. */
const ReplySchema = z.strictObject({
  json: z.unknown(),
  delayMs: z.number().int().nonnegative().optional(),
});

/** One learner turn and what the tutor should produce for it (graded against its TurnView). */
export const TurnSchema = z.strictObject({
  user: z.string().min(1),
  expect: z.record(z.string(), z.unknown()).default({}),
  graders: z.array(z.enum(TURN_GRADERS)).min(1).default(["field-match", "range"]),
  /** Ground truth for contextual graders (probe-truth, answer leak). Never sent to a model. */
  oracle: z.record(z.string(), z.unknown()).optional(),
});

/** Golden session (ADR-021 L2): an ordered conversation checked turn by turn against named policies. */
export const GoldenSessionSchema = z.strictObject({
  id: z.string().regex(SESSION_ID_PATTERN, "id must be lowercase words separated by dashes"),
  description: z.string().default(""),
  /** Learner language for every turn (BCP 47 primary tag). English is the default, Spanish the alternative. */
  lang: z.enum(["en", "es"]).default("en"),
  policies: z.array(z.string().min(1)).default([]),
  /** The session starts with a figure already on screen (the scripted driver anchors the turns to a fixture moment). */
  onScreen: z.boolean().default(false),
  /** Scripted model replies per task, consumed in order by the scripted runtime. Ignored by real runtimes. */
  script: z.partialRecord(z.enum(SCRIPT_TASKS), z.array(ReplySchema)).optional(),
  turns: z.array(TurnSchema).min(1),
});

export type GoldenTurn = z.infer<typeof TurnSchema>;
export type GoldenSession = z.infer<typeof GoldenSessionSchema>;
