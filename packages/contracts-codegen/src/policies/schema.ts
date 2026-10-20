import { z } from "zod";

const Moves = z.array(z.string().min(1)).min(1);
const MoveRule = z.looseObject({ when: z.string().min(1), then: z.looseObject({ action: z.string().min(1), moves: Moves }) });

const Turn = z.looseObject({
  deadlineMs: z.number().int().positive(),
  hardAbortMs: z.number().int().positive(),
  thinkingIndicatorMs: z.number().int().positive(),
  maxModelCalls: z.number().int().positive(),
  maxRepairsPerTask: z.number().int().nonnegative(),
  figMarkerHoldMs: z.number().int().nonnegative(),
  fallbackChain: z.array(z.string()).min(1),
});

const Text = z.looseObject({
  maxQuestionsPerTurn: z.number().int().positive(),
  maxSentences: z.number().int().positive(),
  maxWordsPerSentence: z.number().int().positive(),
});

const Guardrails = z.looseObject({
  defaults: z.looseObject({ mode: z.enum(["off", "shadow", "enforce"]) }),
  pinned: z.array(z.string()),
  input: z.looseObject({ langAllow: z.array(z.string()).min(1).optional() }).optional(),
  safety: z.looseObject({ crisisResources: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional() }).optional(),
});

/** Sections added by ADR-034, R-07 and R-08; the legacy `interpretation` / `policies` stay loosely checked by the generator. */
export const PolicyExtrasSchema = z.looseObject({
  turn: Turn,
  text: Text,
  context: z.looseObject({ recentTurns: z.number().int().positive(), summarizeEveryTurns: z.number().int().positive() }),
  moves: z.record(z.string(), MoveRule),
  runtime: z.looseObject({
    retry: z.looseObject({}),
    repair: z.looseObject({}),
    stall: z.looseObject({}),
    structured: z.looseObject({}),
    fallback: z.looseObject({ ladder: z.array(z.looseObject({ kind: z.string() })).min(1) }),
    budget: z.looseObject({}),
    streaming: z.looseObject({}),
    telemetry: z.looseObject({}),
  }),
  guardrails: Guardrails,
});

export type PolicyExtras = z.infer<typeof PolicyExtrasSchema>;
