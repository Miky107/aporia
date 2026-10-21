import { violation, type Rule, type Violation } from "../violation.js";

const PROBE_KEYS: readonly string[] = ["readout", "param", "from", "to", "order", "span", "lookup"];

/** The valid probe variants (ADR-023 §3); exactly one must be fully present and nothing else. */
const VARIANTS: readonly (readonly string[])[] = [
  ["readout", "param", "from", "to"],
  ["order"],
  ["span"],
  ["lookup"],
];

const RULE_ID = "probe-valid";
const PATH = "question.probe";

const unknownKeys = (keys: readonly string[]): Violation[] =>
  keys
    .filter((key) => !PROBE_KEYS.includes(key))
    .map((key) => violation(RULE_ID, `${PATH}.${key}`, `unknown probe key '${key}'`));

const matchesVariant = (keys: readonly string[]): boolean =>
  VARIANTS.some(
    (variant) => variant.length === keys.length && variant.every((key) => keys.includes(key)),
  );

const badCombination = (keys: readonly string[]): Violation[] =>
  matchesVariant(keys)
    ? []
    : [
        violation(
          RULE_ID,
          PATH,
          `probe keys [${keys.join(", ")}] match no variant: ${VARIANTS.map((v) => `{${v.join(", ")}}`).join(" | ")}`,
        ),
      ];

/** `question.probe`: only known keys, and exactly one variant of them. */
export const probeValid: Rule = {
  id: RULE_ID,
  check(spec) {
    const probe: unknown = spec.question?.probe;
    if (probe === undefined || probe === null || typeof probe !== "object") return [];
    const keys = Object.keys(probe);
    const unknown = unknownKeys(keys);
    return unknown.length > 0 ? unknown : badCombination(keys);
  },
};
