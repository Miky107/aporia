import type { SceneRequest } from "@aporia/core/generated";
import { describe, expect, it, vi } from "vitest";
import type { TurnRun } from "../loop/turn-run.js";
import { composeScene, type ComposeInput } from "../scene/compose.js";
import { fastPathFor } from "../scene/template.js";

const ON = { enabled: true, budgetMs: 1000 } as const;
const VERIFY = { maxRung: "primitive" } as const;
const wall = (): number => performance.now();
const SRC = {} as ComposeInput["src"];

type Template = NonNullable<SceneRequest["template"]>;
const plotted = (template: Template): SceneRequest => ({
  action: "new",
  kind: "function",
  intent: "graph of x squared",
  template,
});
const curve = plotted({ id: "function-curve", params: { expr: "x^2", a: 0, b: 2 } });
const sum = plotted({
  id: "riemann-area",
  params: { expr: "x^2", a: 0, b: 2, n: 512, method: "left" },
});

/** A run with only the fields composeScene reads; `call` is the compose model call. */
function fakeRun(call: ReturnType<typeof vi.fn>): TurnRun {
  return {
    turnId: "turn-1",
    input: { sessionId: "s-1", threadId: "t-1", utterance: { lang: "en" } },
    abortKind: "none",
    call,
    deps: {
      newId: () => "moment-1",
      clock: { now: () => 0 },
      assembler: { assemble: () => ({}) },
      moments: { nextFigNumber: () => Promise.resolve(1) },
      limits: { maxRepairsPerTask: 0 },
    },
  } as unknown as TurnRun;
}

describe("fastPathFor", () => {
  it("is off in the shipped policy, so the compose path runs", () => {
    expect(fastPathFor(curve, VERIFY, wall).kind).toBe("none");
  });

  it("leaves a request without a template to the compose path", () => {
    const plain: SceneRequest = { action: "new", kind: "function", intent: "any figure" };
    expect(fastPathFor(plain, VERIFY, wall, ON).kind).toBe("none");
  });

  it("expands an enabled template and verifies it", () => {
    const result = fastPathFor(curve, VERIFY, wall, ON);
    if (result.kind !== "expanded") throw new Error(`expected an expansion, got ${result.kind}`);
    expect(result.title).toBe("Graph of a function over an interval");
    expect(result.spec.primitives).toHaveLength(2);
  });

  it("expands 512 Riemann slices within the policy budget", () => {
    const result = fastPathFor(sum, VERIFY, wall, ON);
    if (result.kind !== "expanded") throw new Error(`expected an expansion, got ${result.kind}`);
    expect(result.elapsedMs).toBeLessThan(ON.budgetMs);
  });

  it("rejects an unknown template id with the reason", () => {
    const result = fastPathFor(plotted({ id: "nope", params: {} }), VERIFY, wall, ON);
    if (result.kind !== "rejected") throw new Error(`expected a rejection, got ${result.kind}`);
    expect(result.errors).toContain('unknown template "nope"');
  });

  it("rejects a template whose holes fail", () => {
    const result = fastPathFor(
      plotted({ id: "riemann-area", params: { expr: "x", a: 0, b: 2, n: 0, method: "left" } }),
      VERIFY,
      wall,
      ON,
    );
    expect(result.kind).toBe("rejected");
  });
});

describe("composeScene with the fast path", () => {
  it("builds the moment from the template without a model call", async () => {
    const call = vi.fn();
    const outcome = await composeScene(fakeRun(call), { request: curve, src: SRC, fastPath: ON });
    expect(call).not.toHaveBeenCalled();
    if (outcome.kind !== "new") throw new Error(`expected a new moment, got ${outcome.kind}`);
    expect(outcome.moment.title).toBe("Graph of a function over an interval");
    expect(outcome.moment.spec.primitives).toHaveLength(2);
    expect(outcome.degraded).toBe(false);
  });

  it("falls back to the compose call and notes the rejection when the template fails", async () => {
    const call = vi.fn().mockResolvedValue({ ok: false, kind: "invalid_output" });
    const bad = plotted({
      id: "riemann-area",
      params: { expr: "x", a: 0, b: 2, n: 0, method: "left" },
    });
    const outcome = await composeScene(fakeRun(call), { request: bad, src: SRC, fastPath: ON });
    expect(call).toHaveBeenCalledTimes(1);
    expect(outcome.notes.some((note) => JSON.stringify(note).includes("scene.invalid"))).toBe(true);
  });

  it("keeps the compose call when the policy is off", async () => {
    const call = vi.fn().mockResolvedValue({ ok: false, kind: "invalid_output" });
    await composeScene(fakeRun(call), { request: curve, src: SRC });
    expect(call).toHaveBeenCalledTimes(1);
  });
});
