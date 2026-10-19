// TODO(contracts): replace with generated (contracts/schemas/notebook.schema.yaml)
import { z } from "zod";
import { uuidSchema } from "./common.js";

const notebookLineSchema = z.object({
  text: z.string(),
  momentId: uuidSchema.nullable().optional(),
  figNumber: z.int().min(1).nullable().optional(),
  nodeId: z.string().optional(),
  fromThreadId: uuidSchema.nullable().optional(),
});

const toReviewLineSchema = notebookLineSchema.extend({
  mergeQuestion: z.string().optional(),
});

export const notebookResponseSchema = z.object({
  discovered: z.array(notebookLineSchema),
  toReview: z.array(toReviewLineSchema),
  pending: z.array(notebookLineSchema),
});
