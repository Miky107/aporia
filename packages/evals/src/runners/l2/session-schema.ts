import { z } from "zod";

const SESSION_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

/** Graders a session turn may use; schema is excluded because a turn has no output schema of its own. */
const TURN_GRADERS = ["field-match", "json-path-equals", "range", "contains"] as const;

/** One learner turn and what the tutor should produce for it. */
export const TurnSchema = z.strictObject({
  user: z.string().min(1),
  expect: z.record(z.string(), z.unknown()).default({}),
  graders: z.array(z.enum(TURN_GRADERS)).min(1).default(["field-match", "range"]),
});

/** Golden session (ADR-021 L2): an ordered conversation checked turn by turn against named policies. */
export const GoldenSessionSchema = z.strictObject({
  id: z.string().regex(SESSION_ID_PATTERN, "id must be lowercase words separated by dashes"),
  description: z.string().default(""),
  policies: z.array(z.string().min(1)).default([]),
  turns: z.array(TurnSchema).min(1),
});

export type GoldenTurn = z.infer<typeof TurnSchema>;
export type GoldenSession = z.infer<typeof GoldenSessionSchema>;
