import {
  ExplainContextSchema,
  ExplanationSchema,
  IngestExtractSchema,
  IngestInputSchema,
  InterpretInputSchema,
  InterpretationDraftSchema,
  JustificationAssessmentSchema,
  JustificationContextSchema,
  MaterialOutlineInputSchema,
  MaterialOutlineSchema,
  SceneDraftSchema,
  SceneRequestSchema,
  SummaryContextSchema,
  ThreadSummarySchema,
  TurnContextSchema,
  TurnPlanSchema,
  type PromptId,
} from "@aporia/core/generated";
import type { AssembledContext, TaskDefinition, TemplateVars } from "@aporia/model-runtime";
import { z } from "zod";
import { catalogCards, catalogExcerpt } from "./catalog.js";
import { DEFAULT_LANG } from "../domain/lang.js";
import { contractOf, jsonSchemaOf } from "./contract.js";
import { SAY_ACCEPTED, SAY_SENTENCE, SAY_WIRE } from "./wire.js";

/** Callers that know the language (the thread, the turn) pass it as `lang`; without it the prompt uses the product default. */
const LANG_FIELD = { lang: z.string().optional() } as const;

const block = (ctx: AssembledContext, id: string): string =>
  ctx.blocks.find((b) => b.id === id)?.text ?? "";
const dump = (value: unknown): string => (value === undefined ? "" : JSON.stringify(value));
const str = (value: unknown): string =>
  value === undefined || value === null
    ? ""
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

/** Provider-agnostic: the request builder adds the schema block for the prompted strategy, so the slot stays empty. */
const OUTPUT_CONTRACT = "";

type Def<I, O> = TaskDefinition<I, O>;
type Out<S extends z.ZodType> = z.output<S>;

function object(
  schema: z.ZodType,
  streamPaths: readonly string[] = [],
  streamSchemas?: Record<string, z.ZodType>,
): Def<never, never>["output"] {
  return {
    kind: "object",
    schema: schema as never,
    jsonSchema: jsonSchemaOf(schema),
    streamPaths,
    ...(streamSchemas ? { streamSchemas } : {}),
  };
}

type InterpretIn = z.output<typeof InterpretInputSchema>;
/** The stance the thread holds and its goal, so the reading can weigh the message against both. */
const threadVars = ({ thread }: InterpretIn): TemplateVars => ({
  "thread.mode": thread?.mode ?? "",
  "thread.objective": { untrusted: thread?.objective ?? "" },
});
export const interpretTask: Def<InterpretIn, Out<typeof InterpretationDraftSchema>> = {
  contract: contractOf("interpret.utterance" satisfies PromptId),
  input: InterpretInputSchema,
  output: object(InterpretationDraftSchema),
  vars: (input, ctx): TemplateVars => ({
    lang: input.utterance.lang,
    modality: input.utterance.modality,
    text: { untrusted: input.utterance.text ?? "" },
    "gesture.rendered": { untrusted: dump(input.utterance.gesture) },
    "voice.sttConfidence": str(input.utterance.voice?.sttConfidence),
    "voice.interrupted": str(input.utterance.voice?.interrupted),
    "question.text": input.question?.text ?? "",
    "question.expects.kind": input.question?.expects.kind ?? "",
    ...threadVars(input),
    "moment.card": block(ctx, "moment.card"),
    "previous.interpretation": block(ctx, "previous.interpretation"),
    "recent.turns": block(ctx, "recent.turns"),
    outputContract: OUTPUT_CONTRACT,
  }),
};

type PlanIn = z.output<typeof TurnContextSchema>;
type PlanOut = Out<typeof TurnPlanSchema>;
const planCache = new Map<string, Def<PlanIn, PlanOut>["output"]>();

/** plan.turn's `move` enum is narrowed per turn to what policies allow (R-07 §6, dynamic enum). */
function planOutput(allowed: readonly string[]): Def<PlanIn, PlanOut>["output"] {
  const key = [...allowed].sort().join("|");
  const hit = planCache.get(key);
  if (hit) return hit;
  const move = z.enum(allowed as [string, ...string[]]);
  const narrowed = TurnPlanSchema.extend({ move, say: SAY_ACCEPTED });
  const shape = TurnPlanSchema.shape;
  const out = {
    ...object(
      narrowed,
      ["/move", "/strategyId", "/representation", "/fit", "/scene", "/asks", "/say/*"],
      {
        "/move": move,
        "/strategyId": shape.strategyId,
        "/representation": shape.representation,
        "/fit": shape.fit,
        "/scene": shape.scene,
        "/asks": shape.asks,
        "/say/*": SAY_SENTENCE,
      },
    ),
    jsonSchema: jsonSchemaOf(TurnPlanSchema.extend({ move, say: SAY_WIRE })),
    schema: narrowed,
  } as Def<PlanIn, PlanOut>["output"];
  planCache.set(key, out);
  return out;
}

export function planTask(
  allowedMoves: readonly string[],
  domain?: string | null,
): Def<PlanIn, PlanOut> {
  return {
    contract: contractOf("plan.turn", domain),
    input: TurnContextSchema,
    output: planOutput(allowedMoves),
    vars: (input, ctx) => ({
      lang: input.lang,
      modality: input.modality,
      constraints: block(ctx, "constraints"),
      "constraints.autonomy": input.constraints.autonomy,
      "curriculum.context": block(ctx, "curriculum.context"),
      interpretation: block(ctx, "interpretation"),
      "learner.excerpt": block(ctx, "learner.excerpt"),
      "memory.recalled": block(ctx, "memory.recalled"),
      "moment.card": block(ctx, "moment.card"),
      objective: block(ctx, "objective"),
      progression: dump(input.progression),
      "recent.turns": block(ctx, "recent.turns"),
      "thread.epistemicType": str(input.thread.epistemicType),
      "thread.mode": input.thread.mode,
      "thread.summary": block(ctx, "thread.summary"),
      "utterance.text": { untrusted: input.utterance.text },
      "verifier.result": block(ctx, "verifier.result"),
      outputContract: OUTPUT_CONTRACT,
    }),
  };
}

/** A repair attempt carries the draft it repairs (title and spec), so the model edits it instead of starting over. */
const PreviousDraftSchema = SceneDraftSchema.pick({ title: true, spec: true });
const ComposeInputSchema = SceneRequestSchema.extend(LANG_FIELD).extend({
  previousDraft: PreviousDraftSchema.optional(),
});
type SceneIn = z.output<typeof ComposeInputSchema>;
export type ComposeTaskInput = SceneIn;
export const composeTask: Def<SceneIn, Out<typeof SceneDraftSchema>> = {
  contract: contractOf("compose.scene"),
  input: ComposeInputSchema,
  output: object(SceneDraftSchema),
  vars: (input, ctx) => ({
    lang: input.lang ?? DEFAULT_LANG,
    "learner.level": block(ctx, "learner.excerpt"),
    request: dump({
      ...input,
      anchor: undefined,
      lang: undefined,
      previousDraft: undefined,
      repairErrors: undefined,
      spans: undefined,
    }),
    "request.spans": dump(input.spans),
    "anchor.spec": dump(input.anchor?.spec),
    "repair.draft": dump(input.previousDraft),
    "repair.errors": dump(input.repairErrors),
    "catalog.cards": catalogCards(),
    "catalog.excerpt[request.interactionKind]": catalogExcerpt(
      input.interactionKind,
      input.representation,
    ),
    outputContract: OUTPUT_CONTRACT,
  }),
};

type ExplainIn = z.output<typeof ExplainContextSchema>;
const explanationShape = ExplanationSchema.shape;
const explainOutput = {
  ...object(
    ExplanationSchema.extend({ say: SAY_ACCEPTED }),
    ["/mechanism/*", "/say/*", "/reapply"],
    {
      "/mechanism/*": explanationShape.mechanism.element,
      "/say/*": SAY_SENTENCE,
      "/reapply": explanationShape.reapply,
    },
  ),
  jsonSchema: jsonSchemaOf(ExplanationSchema.extend({ say: SAY_WIRE })),
} as Def<ExplainIn, Out<typeof ExplanationSchema>>["output"];
export const explainTaskFor = (
  domain?: string | null,
): Def<ExplainIn, Out<typeof ExplanationSchema>> => ({
  contract: contractOf("explain.mechanism", domain),
  input: ExplainContextSchema,
  output: explainOutput,
  vars: (input, ctx) => ({
    lang: input.lang,
    modality: input.modality,
    "learner.excerpt": block(ctx, "learner.excerpt"),
    misconceptions: dump(input.misconceptions),
    "moment.spec": block(ctx, "moment.spec"),
    objective: block(ctx, "objective"),
    "thread.domain": input.thread?.domain ?? "",
    "utterance.text": { untrusted: input.utterance.text },
    outputContract: OUTPUT_CONTRACT,
  }),
});
export const explainTask = explainTaskFor();

const SummaryInputSchema = SummaryContextSchema.extend(LANG_FIELD);
type SummaryIn = z.output<typeof SummaryInputSchema>;
export const summarizeTask: Def<SummaryIn, Out<typeof ThreadSummarySchema>> = {
  contract: contractOf("summarize.thread"),
  input: SummaryInputSchema,
  output: object(ThreadSummarySchema),
  vars: (input, ctx) => ({
    lang: input.lang ?? DEFAULT_LANG,
    "moment.card": block(ctx, "moment.card"),
    objective: block(ctx, "objective"),
    "recent.turns": { untrusted: input.turns.map((t) => `${t.role}: ${t.text}`).join("\n") },
    "thread.summary": dump(input.previous),
    outputContract: OUTPUT_CONTRACT,
  }),
};

const AssessInputSchema = JustificationContextSchema.extend(LANG_FIELD);
type AssessIn = z.output<typeof AssessInputSchema>;
export const assessTask: Def<AssessIn, Out<typeof JustificationAssessmentSchema>> = {
  contract: contractOf("assess.justification"),
  input: AssessInputSchema,
  output: object(JustificationAssessmentSchema),
  vars: (input) => ({
    lang: input.lang ?? DEFAULT_LANG,
    "request.claim": input.claim,
    "request.criteria": dump(input.criteria),
    "request.justification": { untrusted: input.justification },
    "request.knownMisconceptions": dump(input.knownMisconceptions),
    outputContract: OUTPUT_CONTRACT,
  }),
};

const IngestTaskInputSchema = IngestInputSchema.extend(LANG_FIELD);
type IngestIn = z.output<typeof IngestTaskInputSchema>;
export const ingestTask: Def<IngestIn, Out<typeof IngestExtractSchema>> = {
  contract: contractOf("ingest.extract"),
  input: IngestTaskInputSchema,
  output: object(IngestExtractSchema),
  vars: (input) => ({
    lang: input.lang ?? DEFAULT_LANG,
    "request.document": { untrusted: str(input.document) },
    "request.sourceDocumentId": input.sourceDocumentId,
    outputContract: OUTPUT_CONTRACT,
  }),
};

type MaterialOutlineIn = z.output<typeof MaterialOutlineInputSchema>;
/** Title, headings and excerpt come from the learner's file, so they are untrusted; the parser's kind is state. */
export const materialOutlineTask: Def<MaterialOutlineIn, Out<typeof MaterialOutlineSchema>> = {
  contract: contractOf("material.outline"),
  input: MaterialOutlineInputSchema,
  output: object(MaterialOutlineSchema),
  vars: (input) => ({
    kind: input.kind,
    title: { untrusted: input.title },
    headings: {
      untrusted:
        input.headings.length > 0
          ? input.headings.map((heading) => `- ${heading}`).join("\n")
          : "(none)",
    },
    excerpt: { untrusted: input.excerpt },
    outputContract: OUTPUT_CONTRACT,
  }),
};
