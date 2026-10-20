import {
  createInMemoryCounters,
  fromPolicy,
  LOCAL_CAPS,
  parseGuardrailsConfig,
  resolvePolicy,
  type Counters,
  type ExpectedAnswer,
  type FallbackKind,
  type GuardContext,
  type GuardrailsKit,
  type MomentState,
  type Verdict,
} from "@aporia/guardrails";

export interface GuardRequest {
  readonly text: string;
  readonly momentState: MomentState;
  readonly expected?: ExpectedAnswer | undefined;
  /** Figure numbers the tutor legitimately names ("Fig. 3"): never a numeric answer leak. */
  readonly figNumbers: readonly number[];
}

export interface GuardOutcome {
  readonly verdict: Verdict;
  readonly text: string;
  readonly reasons: readonly string[];
  readonly fallback?: FallbackKind | undefined;
}

export interface OutputGuard {
  check(request: GuardRequest): GuardOutcome;
}


const WORST: Readonly<Record<Verdict, number>> = { pass: 0, flag: 1, block: 2 };

function withLiterals(expected: ExpectedAnswer, literals: readonly number[]): ExpectedAnswer {
  return { ...expected, allowedLiterals: [...(expected.allowedLiterals ?? []), ...literals] };
}

const POLICY = resolvePolicy(parseGuardrailsConfig({}));

export interface MomentFacts {
  readonly momentState: MomentState;
  readonly expected?: ExpectedAnswer | undefined;
  readonly figNumbers: readonly number[];
}

/** Guard context of one spoken text: the moment state decides whether the answer-leak detector is armed. */
export function guardContext(now: () => number, counters: Counters, facts: MomentFacts): GuardContext {
  return {
    caps: LOCAL_CAPS,
    learner: { minor: false, consents: new Set() },
    policy: POLICY,
    counters,
    clock: { nowMs: now },
    moment: {
      state: facts.momentState,
      ...(facts.expected ? { expected: withLiterals(facts.expected, facts.figNumbers) } : {}),
    },
  };
}

/**
 * The model-side answer-leak check (OUT-09) and tone guards of `@aporia/guardrails`, fed with already-gated sentences.
 * The speaker calls it once per sentence, so a leak is blocked before its sentence is spoken (never a prefix of it).
 */
export function createOutputGuard(now: () => number, kit: GuardrailsKit = fromPolicy()): OutputGuard {
  const counters = createInMemoryCounters();
  return {
    check(request) {
      const state = kit.stream.start(guardContext(now, counters, request));
      const parts = [state.feed(request.text), state.end()];
      const worst = parts.reduce<Verdict>((w, r) => (WORST[r.verdict] > WORST[w] ? r.verdict : w), "pass");
      return {
        verdict: worst,
        text: worst === "block" ? "" : parts.map((r) => r.value).join(""),
        reasons: parts.flatMap((r) => r.reasons),
        fallback: parts.find((r) => r.fallback !== undefined)?.fallback,
      };
    },
  };
}

/** Context for guards that keep their own state and read nothing from it (the sentence gate). */
export const standaloneContext = (now: () => number, facts: MomentFacts): GuardContext => guardContext(now, createInMemoryCounters(), facts);
