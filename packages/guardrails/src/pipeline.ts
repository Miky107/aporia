// Declarative composition of guards (R-08 §9). Enforce: first block short-circuits; shadow: measure only.
import { observe } from "./observe.js";
import { noopMetrics, type MetricSample, type MetricsSink } from "./metrics.js";
import { block, flag, pass, worstVerdict } from "./results.js";
import type { FallbackKind, Guard, GuardContext, GuardId, GuardResult, Verdict } from "./types.js";

export interface PipelineOptions {
  readonly id?: GuardId;
  readonly sink?: MetricsSink;
}

interface Acc<T> {
  value: T;
  verdict: Verdict;
  reasons: string[];
  metrics: MetricSample[];
  fallback: FallbackKind | undefined;
}

/** A guard must never throw; if one does, fail open (flag), except pinned guards which fail closed. */
export function safeCheck<I, O>(g: Guard<I, O>, input: I, ctx: GuardContext, fallbackValue: O): GuardResult<O> {
  try {
    return g.check(input, ctx);
  } catch {
    return ctx.policy.isPinned(g.id) ? block(fallbackValue, { reasons: ["guard_error"] })
      : flag(fallbackValue, { reasons: ["guard_error"] });
  }
}

interface Absorb {
  readonly id: GuardId;
  readonly effective: Verdict;
  /** Shadow guards are measured but their value is not applied. */
  readonly apply: boolean;
}

function absorb<T>(acc: Acc<T>, r: GuardResult<T>, { id, effective, apply }: Absorb): void {
  acc.verdict = worstVerdict(acc.verdict, effective);
  acc.reasons.push(...r.reasons.map((x) => `${id}:${x}`));
  acc.metrics.push(...r.metrics);
  if (apply) acc.value = r.value;
  if (r.fallback !== undefined && acc.fallback === undefined && effective !== "pass") acc.fallback = r.fallback;
}

function finish<T>(acc: Acc<T>): GuardResult<T> {
  const opts = { reasons: acc.reasons, metrics: acc.metrics, ...(acc.fallback === undefined ? {} : { fallback: acc.fallback }) };
  if (acc.verdict === "block") return block(acc.value, opts);
  return acc.verdict === "flag" ? flag(acc.value, opts) : pass(acc.value, opts);
}

export function pipeline<T>(guards: readonly Guard<T, T>[], options: PipelineOptions = {}): Guard<T, T> {
  const sink = options.sink ?? noopMetrics;
  return {
    id: options.id ?? "pipeline",
    check(input, ctx) {
      const acc: Acc<T> = { value: input, verdict: "pass", reasons: [], metrics: [], fallback: undefined };
      for (const g of guards) {
        const mode = ctx.policy.modeOf(g.id);
        if (mode === "off") continue;
        const t0 = ctx.clock.nowMs();
        const r = safeCheck(g, acc.value, ctx, acc.value);
        observe(sink, { id: g.id, mode, latencyUs: Math.round((ctx.clock.nowMs() - t0) * 1000) }, r);
        if (mode === "shadow") {
          absorb(acc, r, { id: g.id, effective: r.verdict === "block" ? "flag" : r.verdict, apply: false });
          continue;
        }
        absorb(acc, r, { id: g.id, effective: r.verdict, apply: true });
        if (r.verdict === "block") return finish(acc);
      }
      return finish(acc);
    },
  };
}

/** Makes a standalone guard report its latency and derived metrics (guards composed in a `pipeline` already do). */
export function observed<I, O>(g: Guard<I, O>, sink: MetricsSink): Guard<I, O> {
  return {
    id: g.id,
    check(input, ctx) {
      const t0 = ctx.clock.nowMs();
      const r = g.check(input, ctx);
      observe(sink, { id: g.id, mode: ctx.policy.modeOf(g.id), latencyUs: Math.round((ctx.clock.nowMs() - t0) * 1000) }, r);
      return r;
    },
  };
}
