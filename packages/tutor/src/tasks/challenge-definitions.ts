import {
  ChallengeConceptNamesSchema,
  ChallengeDraftSchema,
  ChallengeInterpretationSchema,
  ChallengeInterpretInputSchema,
  ChallengeNameInputSchema,
  ChallengeReplyInputSchema,
  ChallengeReplySchema,
  ChallengeWriteInputSchema,
} from "@aporia/core/generated";
import type { TaskDefinition, TemplateVars } from "@aporia/model-runtime";
import type { z } from "zod";
import { repairReasons } from "../challenge/repair.js";
import { contractOf, jsonSchemaOf } from "./contract.js";

/**
 * Challenge tasks (ADR-001 success metric): name the concepts a thread worked, write a new problem, read an attempt,
 * reply with what to look at next.
 */

type Def<I, O> = TaskDefinition<I, O>;
type Out<S extends z.ZodType> = z.output<S>;

/** Provider-agnostic: the request builder adds the schema block for the prompted strategy, so the slot stays empty. */
const OUTPUT_CONTRACT = "";

function objectOutput(schema: z.ZodType): Def<never, never>["output"] {
  return {
    kind: "object",
    schema: schema as never,
    jsonSchema: jsonSchemaOf(schema),
    streamPaths: [],
  };
}

const bullets = (items: readonly string[]): string =>
  items.map((item, i) => `${String(i)}. ${item}`).join("\n");

type WriteIn = z.output<typeof ChallengeWriteInputSchema>;
/** Mode, frame, kind, level and support are state chosen by the scheduler; the worked example holds the person's words, so it is untrusted. */
export const challengeWriteTask: Def<WriteIn, Out<typeof ChallengeDraftSchema>> = {
  contract: contractOf("challenge.write"),
  input: ChallengeWriteInputSchema,
  output: objectOutput(ChallengeDraftSchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    mode: input.mode,
    frame: input.frame,
    kind: input.kind,
    level: String(input.level),
    support: input.support,
    conceptLabel: input.conceptLabel,
    previous:
      input.previous.length === 0 ? "(none)" : input.previous.map((p) => `- ${p}`).join("\n"),
    original: { untrusted: [input.original.title, ...input.original.learnerWords].join("\n") },
    repair: input.repair === null ? "(first draft)" : repairReasons(input.repair),
    rejected: { untrusted: input.repair?.problem ?? "(none)" },
    outputContract: OUTPUT_CONTRACT,
  }),
};

type InterpretIn = z.output<typeof ChallengeInterpretInputSchema>;
/** The problem, the criteria and the code's result check are state; the attempt is untrusted and only read, never graded here. */
export const challengeInterpretTask: Def<InterpretIn, Out<typeof ChallengeInterpretationSchema>> = {
  contract: contractOf("challenge.interpret"),
  input: ChallengeInterpretInputSchema,
  output: objectOutput(ChallengeInterpretationSchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    frame: input.frame,
    problem: input.problem,
    lookFor: bullets(input.lookFor),
    resultCheck: input.resultCheck,
    workShown: input.workShown ? "yes" : "no",
    answer: { untrusted: input.answer },
    outputContract: OUTPUT_CONTRACT,
  }),
};

type ReplyIn = z.output<typeof ChallengeReplyInputSchema>;
/** Allowed moves come from policy (independent_autonomy), the next thing to look at from the unmet criteria. */
export const challengeReplyTask: Def<ReplyIn, Out<typeof ChallengeReplySchema>> = {
  contract: contractOf("challenge.reply"),
  input: ChallengeReplyInputSchema,
  output: objectOutput(ChallengeReplySchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    frame: input.frame,
    problem: input.problem,
    mode: input.mode,
    moves: input.moves.join(", "),
    lookNext: input.lookNext ?? "",
    clarificationHint: input.clarificationHint ?? "",
    offerGuided: input.offerGuided ? "yes" : "no",
    resultCheck: input.resultCheck,
    focus: { untrusted: input.focus ?? "(none)" },
    answer: { untrusted: input.answer },
    outputContract: OUTPUT_CONTRACT,
  }),
};

type NameIn = z.output<typeof ChallengeNameInputSchema>;
/** Figure titles are the tutor's own output, so they are state; the thread goal is the person's words, so it is untrusted. */
export const challengeNameTask: Def<NameIn, Out<typeof ChallengeConceptNamesSchema>> = {
  contract: contractOf("challenge.name"),
  input: ChallengeNameInputSchema,
  output: objectOutput(ChallengeConceptNamesSchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    moments: bullets(input.moments),
    goal: { untrusted: input.goal },
    outputContract: OUTPUT_CONTRACT,
  }),
};
