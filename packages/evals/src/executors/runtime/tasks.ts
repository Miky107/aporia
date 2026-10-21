import {
  CurriculumDraftSchema,
  ExplanationSchema,
  IngestExtractSchema,
  InterpretationDraftSchema,
  JustificationAssessmentSchema,
  SceneDraftSchema,
  ThreadSummarySchema,
  TurnPlanSchema,
  type PromptId,
} from "@aporia/core/generated";
import type { AssembledContext, JsonSchema, TaskDefinition } from "@aporia/model-runtime";
import { z } from "zod";
import { at, rec, type Rec } from "./access";
import { contractOf } from "./contract";
import {
  assessVars,
  composeVars,
  curriculumVars,
  explainVars,
  ingestVars,
  interpretVars,
  planVars,
  summarizeVars,
  type VarsBuilder,
} from "./vars";

/** `say` as the model writes it (sentence array) and as the tutor accepts it (one joined string). */
const SAY_WIRE = z.array(z.string().max(300)).min(1).max(8);
const SAY_ACCEPTED = z
  .union([z.string().max(600), SAY_WIRE])
  .transform((say) => (typeof say === "string" ? say : say.join(" ")));

/** What a task receives from an eval case: the case input and its context, both partial and free-form. */
export interface EvalTaskInput {
  readonly input: Rec;
  readonly context: Rec;
}

export type EvalTaskDefinition = TaskDefinition<EvalTaskInput, unknown>;

const jsonSchemaOf = (schema: z.ZodType): JsonSchema =>
  z.toJSONSchema(schema, { io: "output", unrepresentable: "any" });

const envelope = z.object({
  input: z.record(z.string(), z.unknown()),
  context: z.record(z.string(), z.unknown()),
});

interface Spec {
  readonly id: PromptId;
  /** Validates the output; may transform it (`say` array to string). */
  readonly schema: z.ZodType;
  /** What the model is asked to write. */
  readonly wire: z.ZodType;
  readonly vars: VarsBuilder;
}

function define(spec: Spec, domain: string | null): EvalTaskDefinition {
  return {
    contract: contractOf(spec.id, domain),
    input: envelope,
    output: {
      kind: "object",
      schema: spec.schema,
      jsonSchema: jsonSchemaOf(spec.wire),
      streamPaths: [],
    },
    vars: (task: EvalTaskInput, blocks: AssembledContext) =>
      spec.vars(task.input, task.context, blocks),
  };
}

const same = (id: PromptId, schema: z.ZodType, vars: VarsBuilder): Spec => ({
  id,
  schema,
  wire: schema,
  vars,
});

const planWire = TurnPlanSchema.extend({ say: SAY_WIRE });
const planSchema = TurnPlanSchema.extend({ say: SAY_ACCEPTED });
const explainWire = ExplanationSchema.extend({ say: SAY_WIRE });
const explainSchema = ExplanationSchema.extend({ say: SAY_ACCEPTED });

const SPECS: Readonly<Record<string, Spec>> = {
  "interpret.utterance": same("interpret.utterance", InterpretationDraftSchema, interpretVars),
  "plan.turn": { id: "plan.turn", schema: planSchema, wire: planWire, vars: planVars },
  "compose.scene": same("compose.scene", SceneDraftSchema, composeVars),
  "explain.mechanism": {
    id: "explain.mechanism",
    schema: explainSchema,
    wire: explainWire,
    vars: explainVars,
  },
  "summarize.thread": same("summarize.thread", ThreadSummarySchema, summarizeVars),
  "assess.justification": same("assess.justification", JustificationAssessmentSchema, assessVars),
  "ingest.extract": same("ingest.extract", IngestExtractSchema, ingestVars),
  "curriculum.compile": same("curriculum.compile", CurriculumDraftSchema, curriculumVars),
};

export const TASK_IDS: readonly string[] = Object.keys(SPECS);

/** Epistemic domain for the guidance include: explicit input/context `domain`, else the thread's, else none. */
export function domainOf(input: Rec, context: Rec): string | null {
  const raw =
    input.domain ??
    context.domain ??
    at(input, "thread", "epistemicType") ??
    at(input, "thread", "domain");
  return typeof raw === "string" ? raw : null;
}

const memo = new Map<string, EvalTaskDefinition>();

/** Task definition for a case (memoized per task and domain guidance); undefined for unknown tasks. */
export function taskDefinitionFor(
  taskId: string,
  input: unknown,
  context: unknown,
): EvalTaskDefinition | undefined {
  const spec = SPECS[taskId];
  if (spec === undefined) {
    return undefined;
  }
  const domain = domainOf(rec(input), rec(context));
  const key = `${taskId}|${domain ?? ""}`;
  const hit = memo.get(key);
  if (hit !== undefined) {
    return hit;
  }
  const built = define(spec, domain);
  memo.set(key, built);
  return built;
}
