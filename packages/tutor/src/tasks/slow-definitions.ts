import { SlowCodeInputSchema, SlowCodeSchema } from "@aporia/core/generated";
import type { TaskDefinition, TemplateVars } from "@aporia/model-runtime";
import type { z } from "zod";
import { contractOf, jsonSchemaOf } from "./contract.js";

/** Slow layer (ADR-018): sandboxed drawing code for a figure the scene catalog could not fully express. */

type SlowIn = z.output<typeof SlowCodeInputSchema>;
type SlowOut = z.output<typeof SlowCodeSchema>;

/** Provider-agnostic: the request builder adds the schema block for the prompted strategy, so the slot stays empty. */
const OUTPUT_CONTRACT = "";

/**
 * Every field is written by the server from the fast scene and the composer's gap note; no learner text reaches it.
 * The intent and the labels still came out of a model, so they travel as untrusted.
 */
export const slowGenerateTask: TaskDefinition<SlowIn, SlowOut> = {
  contract: contractOf("slow.generate_code"),
  input: SlowCodeInputSchema,
  output: {
    kind: "object",
    schema: SlowCodeSchema,
    jsonSchema: jsonSchemaOf(SlowCodeSchema),
    streamPaths: [],
  },
  vars: (input): TemplateVars => ({
    lang: input.lang,
    representation: input.representation,
    title: { untrusted: input.title },
    intent: { untrusted: input.intent },
    pieces: { untrusted: (input.pieces ?? []).join(", ") || "(none)" },
    model: JSON.stringify(input.model),
    params: JSON.stringify(input.params),
    outputContract: OUTPUT_CONTRACT,
  }),
};
