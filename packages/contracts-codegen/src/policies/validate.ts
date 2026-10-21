import { ContractError } from "../schema/types.js";
import { SUPPORTED_LANGS } from "../lexicons/schema.js";
import { PolicyExtrasSchema, type PolicyExtras } from "./schema.js";

const FORBIDDEN_WORDING = /template/i;
const GUARD_ID = /^(IN|OUT|TL)-\d+$/;

/** A cross-field rule: returns a problem message, or undefined when the document satisfies it. */
type CrossRule = (doc: PolicyExtras) => string | undefined;

const unsupportedLangs = (doc: PolicyExtras): readonly string[] =>
  (doc.guardrails.input?.langAllow ?? []).filter(
    (lang) => !(SUPPORTED_LANGS as readonly string[]).includes(lang),
  );

/** Every state the discovery machine names (initial, transition sources and targets) must be declared under `states`. */
const discoveryProblem = (doc: PolicyExtras): string | undefined => {
  const { initial, states, transitions } = doc.discovery;
  const declared = Object.keys(states);
  if (!declared.includes(initial)) return `discovery.initial "${initial}" is not a declared state`;
  const named = transitions.flatMap((t) => [t.to, ...(t.from === "*" ? [] : t.from)]);
  const unknown = [...new Set(named.filter((s) => !declared.includes(s)))];
  return unknown.length > 0
    ? `discovery transitions name undeclared states: ${unknown.join(", ")}`
    : undefined;
};

/** A stance may only admit moves for states the discovery machine declares, and must switch harder than it adopts. */
const stanceProblem = (doc: PolicyExtras): string | undefined => {
  const declared = Object.keys(doc.discovery.states);
  const named = Object.values(doc.stances).flatMap((stance) => Object.keys(stance.admit ?? {}));
  const unknown = [...new Set(named.filter((state) => !declared.includes(state)))];
  if (unknown.length > 0) return `stances admit undeclared discovery states: ${unknown.join(", ")}`;
  const { adoptAt, switchAt, switchNowAt } = doc.stance;
  return adoptAt <= switchAt && switchAt <= switchNowAt
    ? undefined
    : "stance thresholds must satisfy adoptAt <= switchAt <= switchNowAt";
};

const CROSS_RULES: readonly CrossRule[] = [
  discoveryProblem,
  stanceProblem,
  (doc) =>
    doc.turn.hardAbortMs < doc.turn.deadlineMs
      ? "turn.hardAbortMs must be >= turn.deadlineMs"
      : undefined,
  (doc) =>
    doc.runtime.fallback.ladder.at(-1)?.kind === "give-up"
      ? undefined
      : "runtime.fallback.ladder must end with give-up",
  (doc) =>
    doc.guardrails.pinned.every((id) => GUARD_ID.test(id))
      ? undefined
      : "guardrails.pinned must be guard ids",
  (doc) => {
    const crisis = doc.guardrails.safety?.crisisResources;
    return crisis !== undefined && crisis["default"] === undefined
      ? "guardrails.safety.crisisResources must define a default entry"
      : undefined;
  },
  (doc) => {
    const unsupported = unsupportedLangs(doc);
    return unsupported.length > 0
      ? `guardrails.input.langAllow has unsupported languages: ${unsupported.join(", ")}`
      : undefined;
  },
  (doc) =>
    FORBIDDEN_WORDING.test(JSON.stringify(doc.turn) + JSON.stringify(doc.runtime.fallback))
      ? "turn/runtime fallback must not mention templates (Aporia composes everything)"
      : undefined,
];

const crossProblems = (doc: PolicyExtras): readonly string[] =>
  CROSS_RULES.map((rule) => rule(doc)).filter(
    (problem): problem is string => problem !== undefined,
  );

/** Validates the turn / text / context / moves / runtime / guardrails sections of policies.yaml. */
export function parsePolicyExtras(raw: unknown): PolicyExtras {
  const parsed = PolicyExtrasSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ContractError(
      `policies.yaml: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }
  const problems = crossProblems(parsed.data);
  if (problems.length > 0)
    throw new ContractError(`policies.yaml invalid:\n- ${problems.join("\n- ")}`);
  return parsed.data;
}
