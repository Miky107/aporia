import { parse } from "../../expression/index.js";
import type { SceneSpec } from "../../contracts.js";
import { violation, type Rule, type Violation } from "../violation.js";
import { claimTargets, factualItems } from "./factual.js";

type Claim = NonNullable<SceneSpec["claims"]>[number];

/** Grounding applies to version 2 figures; version 1 keeps the legacy `source` and `provenance` fields. */
const isV2 = (spec: SceneSpec): boolean => spec.version === "2";

const MAX_GENERAL = 2;
const STRICT_KINDS: readonly string[] = ["date", "quote", "quantity"];
const WEAK_MODES: readonly string[] = ["general", "inferred"];

const claimsOf = (spec: SceneSpec): { claim: Claim; path: string }[] =>
  (spec.claims ?? []).map((claim, i) => ({ claim, path: `claims[${String(i)}]` }));

/** Every date, quote or figure shown is covered by a claim that targets it. */
export const ungroundedClaim: Rule = {
  id: "ungrounded-claim",
  check(spec, { catalog }) {
    if (!isV2(spec)) return [];
    const covered = claimTargets(spec);
    return factualItems(spec, catalog)
      .filter((item) => !item.targets.some((t) => covered.has(t)))
      .map((item) =>
        violation(
          "ungrounded-claim",
          item.path,
          `'${item.text.slice(0, 60)}' needs a claim with grounding targeting ${item.targets.join(" or ") || "an event with an id"}`,
        ),
      );
  },
};

const citationProblems = (claim: Claim, spec: SceneSpec): string[] => {
  const known = new Set((spec.citations ?? []).map((c) => c.id));
  const cited = claim.grounding.citations ?? [];
  return [
    ...(claim.grounding.mode === "cited" && cited.length === 0 ? ["cited needs citations"] : []),
    ...cited.filter((id) => !known.has(id)).map((id) => `citation '${id}' is not in citations`),
  ];
};

const modeProblems = (claim: Claim, facts: ReadonlySet<string>): string[] => {
  const { mode, factRef, expr } = claim.grounding;
  return [
    ...(mode === "curated" && (factRef === undefined || !facts.has(factRef))
      ? [`curated factRef '${factRef ?? ""}' is not in the fact pack`]
      : []),
    ...(mode === "computed" && (expr === undefined || !parse(expr).ok)
      ? ["computed needs an expr that parses"]
      : []),
    ...(STRICT_KINDS.includes(claim.kind) && WEAK_MODES.includes(mode)
      ? [`a ${claim.kind} claim cannot be ${mode}`]
      : []),
  ];
};

const problemsOf = (claim: Claim, spec: SceneSpec, facts: ReadonlySet<string>): string[] => [
  ...citationProblems(claim, spec),
  ...modeProblems(claim, facts),
];

/** A claim's grounding is complete for its mode and honest for its kind. */
export const claimGroundingComplete: Rule = {
  id: "claim-grounding-complete",
  check(spec, env) {
    if (!isV2(spec)) return [];
    const facts = new Set((env.facts ?? []).map((f) => f.id));
    return claimsOf(spec).flatMap(({ claim, path }) =>
      problemsOf(claim, spec, facts).map((m) =>
        violation("claim-grounding-complete", `${path}.grounding`, m),
      ),
    );
  },
};

const targetResolves = (spec: SceneSpec): ((target: string) => boolean) => {
  const ids = new Set(spec.primitives.map((p) => p.id));
  const events = new Set(
    (spec.model.data?.events ?? []).flatMap((e) => (e.id === undefined ? [] : [e.id])),
  );
  return (target) =>
    target.startsWith("event:") ? events.has(target.slice(6)) : ids.has(target.split(".")[0] ?? "");
};

/** Claim targets point at primitives or events that exist. */
export const claimTargetsExist: Rule = {
  id: "claim-targets-exist",
  check(spec) {
    const resolves = targetResolves(spec);
    return claimsOf(spec).flatMap(({ claim, path }): Violation[] =>
      (claim.targets ?? [])
        .filter((t) => !resolves(t))
        .map((t) =>
          violation("claim-targets-exist", `${path}.targets`, `'${t}' names nothing in the figure`),
        ),
    );
  },
};

const norm = (text: string): string => text.normalize("NFC");

/** A citation's quote is literally inside the span it names, when the engine supplied the sources. */
export const citationQuoteInSpan: Rule = {
  id: "citation-quote-in-span",
  check(spec, { sources }) {
    if (!sources) return [];
    return (spec.citations ?? []).flatMap((c, i): Violation[] => {
      const path = `citations[${String(i)}]`;
      const span = sources.find(
        (s) => s.sourceDocumentId === c.sourceDocumentId && s.spanId === c.spanId,
      );
      if (!span)
        return [
          violation(
            "citation-quote-in-span",
            path,
            `no span '${c.spanId}' in document '${c.sourceDocumentId}'`,
          ),
        ];
      return norm(span.text).includes(norm(c.quote))
        ? []
        : [
            violation(
              "citation-quote-in-span",
              `${path}.quote`,
              "quote is not a literal substring of the span",
            ),
          ];
    });
  },
};

/** At most two claims may rest on general knowledge. */
export const generalBudget: Rule = {
  id: "general-budget",
  check(spec) {
    const general = claimsOf(spec).filter(({ claim }) => claim.grounding.mode === "general");
    return general.length > MAX_GENERAL
      ? [
          violation(
            "general-budget",
            "claims",
            `${String(general.length)} general claims, at most ${String(MAX_GENERAL)} allowed`,
          ),
        ]
      : [];
  },
};

/** What a probe reads as truth (its readout, or the events of `order`) must not be an interpretation. */
export const probeNotInterpretive: Rule = {
  id: "probe-not-interpretive",
  check(spec) {
    const probe = spec.question?.probe;
    if (!probe) return [];
    const targets = [
      ...(probe.readout === undefined ? [] : [probe.readout]),
      ...(probe.order === undefined
        ? []
        : (spec.model.data?.events ?? []).flatMap((e) =>
            e.id === undefined ? [] : [`event:${e.id}`],
          )),
    ];
    return claimsOf(spec)
      .filter(({ claim }) =>
        (claim.targets ?? []).some((t) => targets.some((x) => t === x || t.startsWith(`${x}.`))),
      )
      .filter(
        ({ claim }) => claim.kind === "interpretation" || WEAK_MODES.includes(claim.grounding.mode),
      )
      .map(({ claim, path }) =>
        violation(
          "probe-not-interpretive",
          path,
          `the probe truth cannot rest on ${claim.kind === "interpretation" ? "an interpretation" : claim.grounding.mode} claim`,
        ),
      );
  },
};
