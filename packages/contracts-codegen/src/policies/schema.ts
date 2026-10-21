import { z } from "zod";

const Moves = z.array(z.string().min(1)).min(1);
const MoveRule = z.looseObject({
  when: z.string().min(1),
  then: z.looseObject({ action: z.string().min(1), moves: Moves }),
});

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
  safety: z
    .looseObject({
      crisisResources: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
    })
    .optional(),
});

/** A state admits one move list, or (aporia) ordered exits that each admit their own list. */
const DiscoveryState = z.union([
  z.looseObject({ moves: Moves }),
  z.looseObject({
    exits: z.array(z.looseObject({ name: z.string().min(1), moves: Moves })).min(1),
  }),
]);
const Transition = z.looseObject({
  id: z.string().min(1),
  from: z.union([z.literal("*"), z.array(z.string().min(1)).min(1)]),
  when: z.string().min(1),
  to: z.string().min(1),
});
const Discovery = z.looseObject({
  initial: z.string().min(1),
  states: z.record(z.string(), DiscoveryState),
  transitions: z.array(Transition).min(1),
});

/** ADR-036 curriculum compile limits and link suggestion thresholds (provisional until measured). */
const Curriculum = z.looseObject({
  maxConcepts: z.number().int().positive(),
  maxPrerequisites: z.number().int().positive(),
  maxSections: z.number().int().positive(),
  minEdgeConfidence: z.number().min(0).max(1),
  linkCandidatesK: z.number().int().positive(),
  linkSuggestThreshold: z.number().min(0).max(1),
});

/** Thread stance hysteresis (ADR-035): when an inferred stance is adopted or replaced. */
const Probability = z.number().min(0).max(1);
const StanceRules = z.looseObject({
  adoptAt: Probability,
  switchAt: Probability,
  switchAfter: z.number().int().positive(),
  switchNowAt: Probability,
});

/** What one stance changes in the engine: prediction gates, the hidden answer and the moves it widens, forbids or admits. */
const MoveList = z.array(z.string().min(1));
const StancePolicy = z.looseObject({
  predictFirst: z.boolean(),
  orientFirst: z.boolean(),
  hiddenAnswer: z.boolean(),
  widen: MoveList,
  forbid: MoveList,
  admit: z.record(z.string(), Moves).optional(),
});
const THREAD_MODES = ["learn", "practice", "studio", "research", "debug"] as const;
const Stances = z.strictObject(
  Object.fromEntries(THREAD_MODES.map((mode) => [mode, StancePolicy])) as Record<
    (typeof THREAD_MODES)[number],
    typeof StancePolicy
  >,
);

/** Sections added by ADR-034, R-07, R-08, ADR-036 and ADR-039; the legacy `interpretation` / `policies` stay loosely checked by the generator. */
export const PolicyExtrasSchema = z.looseObject({
  turn: Turn,
  text: Text,
  context: z.looseObject({
    recentTurns: z.number().int().positive(),
    summarizeEveryTurns: z.number().int().positive(),
  }),
  moves: z.record(z.string(), MoveRule),
  discovery: Discovery,
  runtime: z.looseObject({
    retry: z.looseObject({}),
    repair: z.looseObject({}),
    stall: z.looseObject({}),
    structured: z.looseObject({}),
    fallback: z.looseObject({ ladder: z.array(z.looseObject({ kind: z.string() })).min(1) }),
    budget: z.looseObject({}),
    streaming: z.looseObject({}),
    telemetry: z.looseObject({}),
    byok: z
      .strictObject({
        cloudFallback: z.boolean(),
        testPerMinute: z.number().int().positive(),
        testPerHour: z.number().int().positive(),
        credentialCacheMs: z.number().int().nonnegative(),
      })
      .optional(),
  }),
  guardrails: Guardrails,
  scene: z.looseObject({
    fastPath: z.looseObject({ enabled: z.boolean(), budgetMs: z.number().int().positive() }),
  }),
  curriculum: Curriculum,
  stance: StanceRules,
  stances: Stances,
});

export type PolicyExtras = z.infer<typeof PolicyExtrasSchema>;
