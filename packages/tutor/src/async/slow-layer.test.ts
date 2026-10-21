import type { SessionEventDraft, SlowLayerRecord } from "../domain/types.js";
import type { Finish } from "../loop/finish.js";
import type { TurnRun } from "../loop/turn-run.js";
import { EMPTY_THREAD } from "../ports/memory-context.js";
import { interpretationOf, momentOf } from "../testing/outputs.js";
import { describe, expect, it } from "vitest";
import { slowInputOf, slowLayerJob } from "./slow-layer.js";

const SAFE = "aporia.register(function (ctx) { return ctx.sdk.svg(ctx.width, ctx.height); });";
const GAP: SessionEventDraft = {
  event: "catalog.gap",
  data: { concept: "pendulum", wanted: "a swinging bob", turnId: "t1" },
};

interface Rig {
  readonly saved: SlowLayerRecord[];
  readonly appended: { sessionId: string; draft: SessionEventDraft }[];
  readonly calls: unknown[];
  readonly drain: () => Promise<void>;
  readonly run: TurnRun;
}

function rig(output: unknown, ok = true, store = true): Rig {
  const saved: SlowLayerRecord[] = [];
  const appended: Rig["appended"] = [];
  const calls: unknown[] = [];
  const jobs: ((signal: AbortSignal) => Promise<void>)[] = [];
  const deps = {
    slowLayers: store
      ? { save: (layer: SlowLayerRecord) => Promise.resolve(void saved.push(layer)) }
      : undefined,
    scheduler: {
      submit: (job: { run: (s: AbortSignal) => Promise<void> }) => jobs.push(job.run),
      idle: () => Promise.resolve(),
    },
    assembler: { assemble: () => ({ blocks: [] }) },
    runtime: {
      run: (_t: unknown, input: unknown) => (
        calls.push(input),
        Promise.resolve(ok ? { ok: true, output } : { ok: false })
      ),
    },
    newId: () => "44444444-4444-4444-8444-444444444444",
    tenancy: undefined,
    aiMode: "live",
  };
  const emit = (draft: SessionEventDraft): Promise<void> =>
    Promise.resolve(void appended.push({ sessionId: "s1", draft }));
  const run = {
    deps,
    emit,
    turnId: "t1",
    input: { sessionId: "s1", threadId: "th1" },
  } as unknown as TurnRun;
  const drain = async (): Promise<void> => {
    for (const job of jobs.splice(0)) await job(new AbortController().signal);
  };
  return { saved, appended, calls, drain, run };
}

const done = (notes: readonly SessionEventDraft[], kind: "new" | "kept" = "new"): Finish => ({
  kind: "done",
  move: "explain",
  text: "",
  scene: kind === "new" ? { kind, moment: momentOf(), degraded: false, notes } : { kind, notes },
  interpretation: interpretationOf() as never,
  facts: {} as never,
});

describe("slowLayerJob", () => {
  it("writes, stores and announces a slow layer after a new figure with a catalog gap", async () => {
    const r = rig({ kind: "svg", code: SAFE });
    slowLayerJob(r.run, EMPTY_THREAD("th1"), done([GAP]));
    await r.drain();
    expect(r.saved).toEqual([
      {
        sessionId: "s1",
        threadId: "th1",
        momentId: momentOf().id,
        turnId: "t1",
        sandboxRef: "44444444-4444-4444-8444-444444444444",
        kind: "svg",
        code: SAFE,
        concept: "pendulum",
      },
    ]);
    expect(r.appended).toEqual([
      {
        sessionId: "s1",
        draft: {
          event: "moment.slow_ready",
          data: {
            momentId: momentOf().id,
            sandboxRef: "44444444-4444-4444-8444-444444444444",
            turnId: "t1",
          },
        },
      },
    ]);
  });

  it("does not run without a gap, without a new moment, or without a store", async () => {
    const r = rig({ kind: "svg", code: SAFE });
    slowLayerJob(r.run, EMPTY_THREAD("th1"), done([]));
    slowLayerJob(r.run, EMPTY_THREAD("th1"), done([GAP], "kept"));
    const bare = rig({ kind: "svg", code: SAFE }, true, false);
    slowLayerJob(bare.run, EMPTY_THREAD("th1"), done([GAP]));
    await Promise.all([r.drain(), bare.drain()]);
    expect([...r.calls, ...bare.calls]).toEqual([]);
  });

  it("drops code that fails the static check, and a failed call, without a trace", async () => {
    for (const r of [
      rig({ kind: "svg", code: 'aporia.register(() => fetch("https://x.test"));' }),
      rig(undefined, false),
    ]) {
      slowLayerJob(r.run, EMPTY_THREAD("th1"), done([GAP]));
      await r.drain();
      expect(r.saved).toEqual([]);
      expect(r.appended).toEqual([]);
    }
  });
});

describe("slowInputOf", () => {
  it("reads the intent from the gap and the numbers from the scene", () => {
    const input = slowInputOf(momentOf(), { concept: "riemann", wanted: "" }, "es");
    expect(input).toMatchObject({
      lang: "es",
      intent: "riemann",
      representation: "function",
      title: "Previous figure",
      params: {},
    });
    expect(input.pieces).toEqual(["ax", "f", "riemann", "sum"]);
  });

  it("gives the params at their init with every derived value computed from them", () => {
    const base = momentOf();
    const model = {
      ...base.spec.model,
      params: { F: { init: 4, range: [0, 12] }, N: 20 },
      derived: { mu: "0.5", f_max: "$mu * $N" },
    };
    const input = slowInputOf(
      { ...base, spec: { ...base.spec, model } },
      { concept: "friction", wanted: "" },
      "es",
    );
    expect(input.params).toEqual({ F: 4, N: 20, mu: 0.5, f_max: 10 });
  });
});
