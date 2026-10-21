import type { TemplateVars } from "@aporia/model-runtime";
import type { AssembledContext } from "@aporia/model-runtime";
import { catalogCards, catalogExcerpt } from "@aporia/tutor";
import { at, dump, list, rec, str, type Rec } from "./access";

/** Language used when neither the input nor the case names one. English is the primary product language. */
const DEFAULT_LANG = "en";

/** Provider-agnostic: the request builder adds the schema block for the prompted strategy, so the slot stays empty. */
const OUTPUT_CONTRACT = "";

const block = (ctx: AssembledContext, id: string): string =>
  ctx.blocks.find((b) => b.id === id)?.text ?? "";
const untrusted = (text: string): { untrusted: string } => ({ untrusted: text });

/** Eval case inputs are partial: the utterance is either nested under `utterance` or flat on the input. */
function utteranceOf(input: Rec): Rec {
  const nested = rec(input.utterance);
  return Object.keys(nested).length > 0 ? nested : input;
}

function questionOf(input: Rec, context: Rec): Rec {
  return rec(input.question ?? context.question);
}

export type VarsBuilder = (input: Rec, context: Rec, blocks: AssembledContext) => TemplateVars;

export const interpretVars: VarsBuilder = (input, context, ctx) => {
  const utterance = utteranceOf(input);
  const question = questionOf(input, context);
  return {
    lang: str(utterance.lang, DEFAULT_LANG),
    modality: str(utterance.modality, "text"),
    text: untrusted(str(utterance.text)),
    "gesture.rendered": untrusted(dump(utterance.gesture)),
    "voice.sttConfidence": str(at(utterance, "voice", "sttConfidence")),
    "voice.interrupted": str(at(utterance, "voice", "interrupted")),
    "question.text": str(question.text),
    "question.expects.kind": str(at(question, "expects", "kind")),
    "thread.mode": str(at(input, "thread", "mode") ?? at(context, "thread", "mode")),
    "thread.objective": untrusted(
      str(at(input, "thread", "objective") ?? at(context, "thread", "objective")),
    ),
    "moment.card": block(ctx, "moment.card"),
    "previous.interpretation": block(ctx, "previous.interpretation"),
    "recent.turns": block(ctx, "recent.turns"),
    vocabulary: Array.isArray(context.vocabulary)
      ? list(context.vocabulary)
          .map((v) => str(v))
          .join(", ")
      : str(context.vocabulary),
    outputContract: OUTPUT_CONTRACT,
  };
};

export const planVars: VarsBuilder = (input, _context, ctx) => ({
  lang: str(input.lang, DEFAULT_LANG),
  modality: str(input.modality, "text"),
  constraints: block(ctx, "constraints") || dump(input.constraints),
  "constraints.autonomy": str(at(input, "constraints", "autonomy"), "guided"),
  interpretation: block(ctx, "interpretation"),
  "learner.excerpt": block(ctx, "learner.excerpt"),
  "memory.recalled": block(ctx, "memory.recalled"),
  "moment.card": block(ctx, "moment.card"),
  objective: block(ctx, "objective"),
  progression: dump(input.progression ?? input.session),
  "recent.turns": block(ctx, "recent.turns"),
  "thread.epistemicType": str(at(input, "thread", "epistemicType")),
  "thread.mode": str(at(input, "thread", "mode")),
  "thread.summary": block(ctx, "thread.summary"),
  "utterance.text": untrusted(str(at(input, "utterance", "text") ?? input.text)),
  "verifier.result": block(ctx, "verifier.result"),
  outputContract: OUTPUT_CONTRACT,
});

export const composeVars: VarsBuilder = (input, _context, ctx) => ({
  lang: str(input.lang, DEFAULT_LANG),
  "learner.level": block(ctx, "learner.excerpt"),
  request: dump({
    ...input,
    anchor: undefined,
    previousDraft: undefined,
    repairErrors: undefined,
    spans: undefined,
  }),
  "request.spans": dump(input.spans),
  "anchor.spec": dump(at(input, "anchor", "spec")),
  "repair.draft": dump(input.previousDraft),
  "repair.errors": dump(input.repairErrors),
  "catalog.cards": catalogCards(),
  "catalog.excerpt[request.interactionKind]": catalogExcerpt(str(input.interactionKind)),
  outputContract: OUTPUT_CONTRACT,
});

export const explainVars: VarsBuilder = (input, _context, ctx) => ({
  lang: str(input.lang, DEFAULT_LANG),
  modality: str(input.modality, "text"),
  "interpretation.history": block(ctx, "interpretation.history"),
  "learner.excerpt": block(ctx, "learner.excerpt"),
  misconceptions: dump(input.misconceptions),
  "moment.spec": block(ctx, "moment.spec") || dump(input.spec),
  objective: block(ctx, "objective"),
  "thread.domain": str(at(input, "thread", "domain")),
  "utterance.text": untrusted(str(at(input, "utterance", "text") ?? input.text)),
  outputContract: OUTPUT_CONTRACT,
});

const turnLine = (turn: unknown): string => `${str(at(turn, "role"))}: ${str(at(turn, "text"))}`;

export const summarizeVars: VarsBuilder = (input, _context, ctx) => ({
  lang: str(input.lang, DEFAULT_LANG),
  "moment.card": block(ctx, "moment.card"),
  objective: block(ctx, "objective"),
  "recent.turns": untrusted(list(input.turns).map(turnLine).join("\n")),
  "thread.summary": dump(input.previous),
  outputContract: OUTPUT_CONTRACT,
});

export const assessVars: VarsBuilder = (input) => ({
  lang: str(input.lang, DEFAULT_LANG),
  "request.claim": str(input.claim),
  "request.criteria": dump(input.criteria),
  "request.justification": untrusted(str(input.justification)),
  "request.knownMisconceptions": dump(input.knownMisconceptions),
  outputContract: OUTPUT_CONTRACT,
});

export const ingestVars: VarsBuilder = (input) => ({
  lang: str(input.lang, DEFAULT_LANG),
  "request.document": untrusted(str(input.document)),
  "request.sourceDocumentId": str(input.sourceDocumentId, "doc-eval"),
  outputContract: OUTPUT_CONTRACT,
});

export const curriculumVars: VarsBuilder = (input) => ({
  lang: str(input.lang, DEFAULT_LANG),
  "request.goal": str(input.goal),
  "request.existingKeys": JSON.stringify(
    Array.isArray(input.existingKeys) ? input.existingKeys : [],
  ),
  "request.outline": untrusted(JSON.stringify(Array.isArray(input.outline) ? input.outline : [])),
  "request.document": untrusted(str(input.document)),
  outputContract: OUTPUT_CONTRACT,
});
