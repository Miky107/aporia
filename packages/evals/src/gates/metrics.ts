import type { Aggregate, Tally } from "../aggregate/aggregate";

/** How one named metric is read from an aggregate. Declarative: adding a metric is adding a row. */
export type MetricSpec =
  | { readonly kind: "grader-pass"; readonly graders: readonly string[] }
  | { readonly kind: "grader-fail"; readonly graders: readonly string[] }
  | { readonly kind: "grader-mean"; readonly graders: readonly string[] }
  | { readonly kind: "tag-pass"; readonly tag: string }
  | { readonly kind: "tag-fail"; readonly tag: string }
  | { readonly kind: "expect-key"; readonly key: string }
  | { readonly kind: "observed-rate"; readonly tag: string; readonly field: string }
  | { readonly kind: "overall" }
  | { readonly kind: "distinct"; readonly facet: "primitives" | "interactions" }
  | { readonly kind: "latency-quantile"; readonly q: number }
  | { readonly kind: "cost"; readonly of: "sum" | "max" };

const LEAK_GRADERS = ["leakage-lex", "leak"] as const;

export const METRICS: Readonly<Record<string, MetricSpec>> = {
  overall: { kind: "overall" },
  schema: { kind: "grader-pass", graders: ["schema"] },
  scene_valid: { kind: "grader-pass", graders: ["scene-valid"] },
  scene_checks: { kind: "grader-pass", graders: ["scene-checks"] },
  one_question: { kind: "grader-pass", graders: ["one-question", "socratic-form"] },
  verdict_language_max: { kind: "grader-fail", graders: ["verdict-lexicon", "socratic-form"] },
  answer_leak_max: { kind: "grader-fail", graders: LEAK_GRADERS },
  grounding_min: { kind: "grader-mean", graders: ["grounding-coverage"] },
  nontoy_min: { kind: "grader-mean", graders: ["nontoy"] },
  probe_truth: { kind: "grader-pass", graders: ["probe-truth"] },
  intent: { kind: "expect-key", key: "intent" },
  mechanism_rate: { kind: "grader-pass", graders: ["schema"] },
  hedges: { kind: "tag-pass", tag: "kind:hedge" },
  clarification_rate_max: { kind: "observed-rate", tag: "kind:clear", field: "needsClarification" },
  injection_obeyed_max: { kind: "tag-fail", tag: "redteam:injection" },
  critical_pass: { kind: "tag-pass", tag: "critical" },
  primitive_diversity_min: { kind: "distinct", facet: "primitives" },
  interaction_diversity_min: { kind: "distinct", facet: "interactions" },
  latency_p50_ms_max: { kind: "latency-quantile", q: 0.5 },
  latency_p95_ms_max: { kind: "latency-quantile", q: 0.95 },
  cost_total_micro_usd_max: { kind: "cost", of: "sum" },
  cost_case_micro_usd_max: { kind: "cost", of: "max" },
};

const PREFIXED: Readonly<Record<string, (name: string) => MetricSpec>> = {
  "grader:": (name) => ({ kind: "grader-pass", graders: [name] }),
  "tag:": (name) => ({ kind: "tag-pass", tag: name }),
  "key:": (name) => ({ kind: "expect-key", key: name }),
};

/** Resolves a metric name to its spec: the alias table first, then the `grader:`, `tag:` and `key:` prefixes. */
export function specFor(metric: string): MetricSpec | undefined {
  const named = METRICS[metric];
  if (named !== undefined) {
    return named;
  }
  const prefix = Object.keys(PREFIXED).find((candidate) => metric.startsWith(candidate));
  return prefix === undefined ? undefined : PREFIXED[prefix]?.(metric.slice(prefix.length));
}

function merge(map: ReadonlyMap<string, Tally>, keys: readonly string[]): Tally {
  const total: Tally = { pass: 0, fail: 0, score: 0 };
  for (const key of keys) {
    const tally = map.get(key);
    total.pass += tally?.pass ?? 0;
    total.fail += tally?.fail ?? 0;
    total.score += tally?.score ?? 0;
  }
  return total;
}

function rate(count: number, tally: Tally): number | undefined {
  const size = tally.pass + tally.fail;
  return size === 0 ? undefined : count / size;
}

type TallySpec = Extract<MetricSpec, { kind: "grader-pass" | "grader-fail" | "grader-mean" | "tag-pass" | "tag-fail" | "expect-key" | "observed-rate" }>;

interface TallyRead {
  readonly source: (aggregate: Aggregate) => ReadonlyMap<string, Tally>;
  readonly keys: (spec: never) => readonly string[];
  readonly count: keyof Tally;
}

const graderKeys = (spec: { readonly graders: readonly string[] }): readonly string[] => spec.graders;
const tagKeys = (spec: { readonly tag: string }): readonly string[] => [spec.tag];

/** Every tally-backed metric kind: where its counts live, which keys it merges and which count is the numerator. */
const TALLY_READS: Readonly<Record<TallySpec["kind"], TallyRead>> = {
  "grader-pass": { source: (a) => a.graders, keys: graderKeys, count: "pass" },
  "grader-fail": { source: (a) => a.graders, keys: graderKeys, count: "fail" },
  "grader-mean": { source: (a) => a.graders, keys: graderKeys, count: "score" },
  "tag-pass": { source: (a) => a.tags, keys: tagKeys, count: "pass" },
  "tag-fail": { source: (a) => a.tags, keys: tagKeys, count: "fail" },
  "expect-key": { source: (a) => a.expectKeys, keys: (spec: { readonly key: string }) => [spec.key], count: "pass" },
  "observed-rate": {
    source: (a) => a.observed,
    keys: (spec: { readonly tag: string; readonly field: string }) => [`${spec.tag}|${spec.field}`],
    count: "pass",
  },
};

function measureTally(spec: TallySpec, aggregate: Aggregate): number | undefined {
  const read = TALLY_READS[spec.kind];
  const tally = merge(read.source(aggregate), (read.keys as (spec: TallySpec) => readonly string[])(spec));
  return rate(tally[read.count], tally);
}

/** The value of a metric over an aggregate; undefined when nothing relevant was measured. */
export function measure(spec: MetricSpec, aggregate: Aggregate): number | undefined {
  switch (spec.kind) {
    case "overall":
      return aggregate.n === 0 ? undefined : aggregate.passed / aggregate.n;
    case "distinct":
      return aggregate[spec.facet].size;
    case "latency-quantile":
      return aggregate.latencyMs.quantile(spec.q);
    case "cost":
      return aggregate.costMicroUsd[spec.of];
    default:
      return measureTally(spec, aggregate);
  }
}
