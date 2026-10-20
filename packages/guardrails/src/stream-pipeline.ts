// Composition of StreamGuards with a bounded hold-back window: text is never released before every guard saw it.
import { observe } from "./observe.js";
import { noopMetrics, type MetricSample, type MetricsSink } from "./metrics.js";
import { block, flag, pass } from "./results.js";
import type { FallbackKind, GuardContext, GuardId, GuardResult, StreamGuard, StreamGuardState } from "./types.js";

interface Active {
  readonly id: GuardId;
  readonly mode: "shadow" | "enforce";
  readonly state: StreamGuardState;
}

/** Withholds the last `k` characters; memory is O(k). */
export class HoldBack {
  private held = "";
  constructor(private readonly k: number) {}

  push(chunk: string): string {
    this.held += chunk;
    if (this.held.length <= this.k) return "";
    const cut = this.held.length - this.k;
    const out = this.held.slice(0, cut);
    this.held = this.held.slice(cut);
    return out;
  }

  flush(): string {
    const out = this.held;
    this.held = "";
    return out;
  }

  drop(): void {
    this.held = "";
  }
}

export function streamPipeline(guards: readonly StreamGuard[], sink: MetricsSink = noopMetrics): StreamGuard {
  const holdBack = guards.reduce((m, g) => Math.max(m, g.holdBack), 0);
  return { id: "stream-pipeline", holdBack, start: (ctx) => startPipeline(guards, ctx, holdBack, sink) };
}

function activate(guards: readonly StreamGuard[], ctx: GuardContext): Active[] {
  const out: Active[] = [];
  for (const g of guards) {
    const mode = ctx.policy.modeOf(g.id);
    if (mode !== "off") out.push({ id: g.id, mode, state: g.start(ctx) });
  }
  return out;
}

/** Accumulated outcome between two reads of the pipeline. */
class Outcome {
  blocked = false;
  worst: "pass" | "flag" = "pass";
  fallback: FallbackKind | undefined;
  reasons: string[] = [];
  metrics: MetricSample[] = [];

  add(id: GuardId, r: GuardResult<string>): void {
    this.reasons.push(...r.reasons.map((x) => `${id}:${x}`));
    this.metrics.push(...r.metrics);
    if (r.verdict !== "pass") this.worst = "flag";
    if (r.fallback !== undefined && this.fallback === undefined && r.verdict !== "pass") this.fallback = r.fallback;
  }

  /** Builds the result for `value` and clears per-read state (a block is sticky). */
  take(value: string): GuardResult<string> {
    const opts = { reasons: this.reasons, metrics: this.metrics, ...(this.fallback === undefined ? {} : { fallback: this.fallback }) };
    this.reasons = [];
    this.metrics = [];
    if (this.blocked) return block("", opts);
    return this.worst === "flag" ? flag(value, opts) : pass(value, opts);
  }
}

type Step = (s: StreamGuardState, text: string) => GuardResult<string>;

function startPipeline(guards: readonly StreamGuard[], ctx: GuardContext, k: number, sink: MetricsSink): StreamGuardState {
  const active = activate(guards, ctx);
  const buffer = new HoldBack(k);
  const out = new Outcome();

  const runOne = (a: Active, text: string, step: Step): string => {
    const t0 = ctx.clock.nowMs();
    const r = step(a.state, text);
    observe(sink, { id: a.id, mode: a.mode, latencyUs: Math.round((ctx.clock.nowMs() - t0) * 1000) }, r);
    out.add(a.id, r);
    if (a.mode !== "enforce") return text;
    if (r.verdict === "block") out.blocked = true;
    return r.value;
  };

  const run = (chunk: string, step: Step): string => {
    let text = chunk;
    for (const a of active) {
      text = runOne(a, text, step);
      if (out.blocked) return "";
    }
    return text;
  };

  const release = (text: string, flush: boolean): string => {
    if (out.blocked) {
      buffer.drop();
      return "";
    }
    const released = buffer.push(text);
    return flush ? released + buffer.flush() : released;
  };

  const advance = (chunk: string, step: Step, flush: boolean): GuardResult<string> =>
    out.blocked ? block("", { reasons: ["already_blocked"] }) : out.take(release(run(chunk, step), flush));

  return {
    feed: (chunk) => advance(chunk, (s, t) => s.feed(t), false),
    end: () => advance("", (s) => s.end(), true),
  };
}
