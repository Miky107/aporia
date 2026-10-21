import { createModelRuntime, type ModelRuntime } from "@aporia/model-runtime";
import {
  createScriptedProvider,
  createVirtualClock,
  drive,
  errorOf,
  failAttempt,
  jsonAttempt,
  usage,
  type ScriptedProvider,
} from "@aporia/model-runtime/testing";
import { testRegistry } from "@aporia/tutor/testing";
import { describe, expect, it } from "vitest";
import type { ExecOutcome } from "../../domain/exec";
import type { TaskExecutor, TaskInput } from "../../runners/l1/task-executor";
import { createRuntimeExecutor } from "./runtime-executor";

const SIGNAL = new AbortController().signal;

const OUTPUTS: Readonly<Record<string, unknown>> = {
  "interpret.utterance": { intent: "question", confidence: 0.9, needsClarification: false },
  "plan.turn": {
    move: "elicit_prediction",
    representation: "none",
    fit: "the figure on screen already shows the sum",
    rationale: "invite a prediction",
    say: ["Look at the figure.", "What do you think will happen?"],
    scene: null,
    strategyId: "predict_then_experiment",
  },
  "summarize.thread": {
    established: [{ text: "explores", eventIds: ["t1:learner"] }],
    figRefs: [],
    misconceptions: [],
    openHypotheses: [],
    pendingQuestions: [],
  },
  "explain.mechanism": {
    mechanism: [],
    reapply: { question: "And with x cubed?", set: { n: 8 } },
    say: ["Each rectangle fits better."],
  },
};

interface Rig {
  readonly executor: TaskExecutor;
  readonly provider: ScriptedProvider;
  readonly run: (task: TaskInput) => Promise<ExecOutcome>;
}

function rig(script: Parameters<typeof createScriptedProvider>[0]["script"]): Rig {
  const clock = createVirtualClock();
  const provider = createScriptedProvider({ id: "p", clock, script });
  const runtime: ModelRuntime = createModelRuntime({
    registry: testRegistry(),
    providers: new Map([[provider.id, provider]]),
    policy: { stallFailoverMs: 60_000, retryBackoffMs: 250 },
    clock,
  });
  const executor = createRuntimeExecutor({ runtime, profile: "test", privacy: "cloud" });
  return { executor, provider, run: (task) => drive(clock, executor.execute(task, SIGNAL)) };
}

const caseOf = (task: string, input: Record<string, unknown> = {}): TaskInput => ({
  caseId: `${task}/case`,
  task,
  input,
  context: {},
});

const byTask = (
  _call: number,
  req: { output: { kind: string; name?: string } },
): ReturnType<typeof jsonAttempt> => {
  const name =
    req.output.kind === "json"
      ? (req.output.name ?? "").replace(/^emit_/, "").replace("_", ".")
      : "";
  return jsonAttempt(JSON.stringify(OUTPUTS[name] ?? {}), 40, usage(100, 20));
};

describe("createRuntimeExecutor with a scripted provider", () => {
  it.each(Object.keys(OUTPUTS))("executes %s and returns the scripted output", async (task) => {
    const { run, provider } = rig(byTask);
    const outcome = await run(
      caseOf(task, { utterance: "hello", thread: { epistemicType: "empirical" } }),
    );
    expect(provider.calls).toBe(1);
    expect(outcome.output).not.toHaveProperty("error");
    expect(outcome.output).toMatchObject(
      task === "interpret.utterance" ? { intent: "question" } : {},
    );
  });

  it("joins the plan say array into one string", async () => {
    const outcome = await rig(byTask).run(caseOf("plan.turn", { utterance: "hello" }));
    expect(outcome.output).toMatchObject({
      say: "Look at the figure. What do you think will happen?",
    });
  });

  it("meta carries latency, cost and token fields from the invocation", async () => {
    const { meta } = await rig(byTask).run(caseOf("interpret.utterance", { utterance: "hello" }));
    expect(meta.source).toBe("runtime");
    expect(meta.providerProfile).toBe("test");
    expect(meta.usage).toEqual({ inputTokens: 100, outputTokens: 20 });
    expect(typeof meta.costMicroUsd).toBe("number");
    expect(meta.costMicroUsd).toBeGreaterThan(0);
    expect(meta.latencyMs).toBeGreaterThanOrEqual(0);
    expect(meta.modelId).not.toBe("");
    expect(meta.repaired).toBe(false);
  });

  it("an unknown task is a failing outcome and never reaches the provider", async () => {
    const { run, provider } = rig(byTask);
    const outcome = await run(caseOf("no.such.task"));
    expect(outcome.output).toEqual({ error: { kind: "unknown_task", causes: ["no.such.task"] } });
    expect(provider.calls).toBe(0);
  });

  it("a provider failure becomes an error outcome, not a crash", async () => {
    const { run } = rig(() => failAttempt(errorOf("auth")));
    const outcome = await run(caseOf("interpret.utterance", { utterance: "hello" }));
    expect(outcome.output).toHaveProperty("error.kind");
    expect(outcome.output).toHaveProperty("error.causes");
    expect(outcome.meta.source).toBe("runtime");
  });

  it("output that never validates becomes an error outcome", async () => {
    const { run } = rig(() => jsonAttempt(JSON.stringify({ nonsense: true })));
    const outcome = await run(caseOf("interpret.utterance", { utterance: "hello" }));
    expect(outcome.output).toHaveProperty("error.kind");
  });

  it("uses the provided executor name, defaulting to runtime", () => {
    expect(rig(byTask).executor.name).toBe("runtime");
  });
});
