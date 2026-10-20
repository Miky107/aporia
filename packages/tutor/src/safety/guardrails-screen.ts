import { GUARDRAILS } from "@aporia/core/generated";
import { createInMemoryCounters, fromPolicy, GuardrailsConfigSchema, LOCAL_CAPS, type GuardContext, type GuardrailsKit } from "@aporia/guardrails";
import type { SafetyInput, SafetyScreen } from "./port.js";
import { verdictOf } from "./verdict.js";

/** The same kit the api builds: the generated GUARDRAILS, validated, enforced. */
export const defaultGuardrailsKit = (): GuardrailsKit => fromPolicy(GuardrailsConfigSchema.parse(GUARDRAILS));

/** The screen reads no clock: its only time-dependent metric is a latency, which a constant clock makes deterministic. */
const CLOCK = { nowMs: () => 0 };

/** Adapter over the guardrails input chain. Only IN-07 (self-harm) and IN-08 (harmful) can yield a non-clear verdict. */
export function createGuardrailsSafetyScreen(kit: GuardrailsKit = defaultGuardrailsKit()): SafetyScreen {
  const counters = createInMemoryCounters();
  return {
    screen: ({ text, lang, intent }: SafetyInput) => {
      const ctx: GuardContext = { lang, caps: LOCAL_CAPS, learner: { minor: false, consents: new Set() }, policy: kit.policy, counters, clock: CLOCK };
      const turn = kit.turn({ text, ...(intent === undefined ? {} : { intent }) });
      return verdictOf(kit.input.check(turn, ctx));
    },
  };
}
