import { z } from "zod";

const note = z.string().trim().min(1).max(500);
export const continuationInput = z.object({
  focus: note.describe(
    "Current concrete task serving the project goal; an authored summary, not learner evidence.",
  ),
  outcome: note
    .optional()
    .describe(
      "Intended capability, decision or result. Retained if omitted; replace when the person changes purpose. A new source or example alone does not change it.",
    ),
  gap: note.optional().describe("The specific unresolved uncertainty; omit when resolved."),
  returnTo: note
    .optional()
    .describe("The larger task to resume after this prerequisite or detour."),
  next: note
    .optional()
    .describe("A proposed next action, revised from the next actual user reply."),
  figure: z
    .number()
    .int()
    .min(1)
    .nullable()
    .optional()
    .describe("Current figure, or null for a text-only task. Must already exist."),
  relation: note.optional().describe("The relation the current figure needs to make observable."),
});
export const activityInput = z
  .array(
    z.object({
      figure: z.number().int().min(1),
      activity: z.enum(["active", "deferred", "closed"]),
    }),
  )
  .max(20);
