import type { z } from "zod";
import type { AssembledContext } from "../domain/context.js";
import type { PromptContract } from "../domain/contract.js";
import type { JsonPointerPattern, JsonSchema } from "../domain/json.js";
import type { TemplateVars } from "../template/template.js";

export type TaskOutput<O> =
  | {
      readonly kind: "object";
      readonly schema: z.ZodType<O>;
      readonly jsonSchema: JsonSchema;
      readonly streamPaths: readonly JsonPointerPattern[];
      /** Optional sub-schemas (by pointer pattern) used to validate each closed subtree before emitting `partial`. */
      readonly streamSchemas?: Readonly<Record<JsonPointerPattern, z.ZodType>>;
    }
  | { readonly kind: "text" };

export interface TaskDefinition<I, O> {
  readonly contract: PromptContract;
  readonly input: z.ZodType<I>;
  readonly output: TaskOutput<O>;
  /** Pure. */
  readonly vars: (input: I, context: AssembledContext) => TemplateVars;
}
