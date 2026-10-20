import { fromPolicy, type ExpectedAnswer, type GuardContext, type GuardrailsKit } from "@aporia/guardrails";

let kit: GuardrailsKit | undefined;

function defaultKit(): GuardrailsKit {
  kit ??= fromPolicy();
  return kit;
}

function contextFor(policy: GuardrailsKit["policy"], expected: ExpectedAnswer, lang: string | undefined): GuardContext {
  const counters = new Map<string, number>();
  return {
    caps: { locality: "local", zdr: false, structuredOutput: "native", reasoning: false, streaming: false },
    learner: { minor: false, consents: new Set() },
    moment: { state: "awaiting_prediction", expected },
    ...(lang === undefined ? {} : { lang }),
    policy,
    counters: {
      peek: (key) => counters.get(key) ?? 0,
      add(key, delta) {
        const next = (counters.get(key) ?? 0) + delta;
        counters.set(key, next);
        return next;
      },
    },
    clock: { nowMs: () => 0 },
  };
}

const LEAK_REASON = /(?:^|:)(leak\.[\w-]+)$/;

/**
 * Runs the OUT-09 matcher through the text chain and keeps only its `leak.*` reasons (chain prefixes stripped).
 * `lang` selects the language-keyed lexicon; absent, the matcher merges every language.
 */
export function leakReasons(text: string, expected: ExpectedAnswer, lang?: string): readonly string[] {
  const guards = defaultKit();
  const result = guards.text.check(text, contextFor(guards.policy, expected, lang));
  return result.reasons.flatMap((reason) => LEAK_REASON.exec(reason)?.[1] ?? []);
}
