import { describe, expect, it } from "vitest";
import type { AgentEvent } from "./ports";
import { PromptRun, watchPrompt, type WatchHooks } from "./prompt-run";
import { collect, sleep } from "./testing/helpers";

const DONE: AgentEvent = { type: "done", stopReason: "end_turn" };

/** Hooks that record which side effects ran, in order. */
function recorder(): { calls: string[]; hooks: WatchHooks } {
  const calls: string[] = [];
  const hooks: WatchHooks = {
    cancel: () => {
      calls.push("cancel");
      return Promise.resolve();
    },
    kill: () => {
      calls.push("kill");
      return Promise.resolve();
    },
  };
  return { calls, hooks };
}

describe("PromptRun", () => {
  it("delivers pushed events, then the terminal event, then closes", async () => {
    const run = new PromptRun();
    run.push({ type: "message_chunk", text: "a" });
    run.finish(DONE);
    await expect(collect(run.events())).resolves.toEqual([
      { type: "message_chunk", text: "a" },
      DONE,
    ]);
    expect(run.isSettled).toBe(true);
  });

  it("settles once and drops anything pushed after the terminal event", async () => {
    const run = new PromptRun();
    run.finish(DONE);
    run.finish({ type: "error", code: "agent_error", message: "late" });
    run.push({ type: "message_chunk", text: "late" });
    await expect(collect(run.events())).resolves.toEqual([DONE]);
  });

  it("reports unsettled until a terminal event arrives", () => {
    const run = new PromptRun();
    expect(run.isSettled).toBe(false);
    run.finish(DONE);
    expect(run.isSettled).toBe(true);
  });
});

describe("watchPrompt deadline", () => {
  it("ends the run as a timeout and kills the transport when the deadline passes", async () => {
    const run = new PromptRun();
    const { calls, hooks } = recorder();
    const dispose = watchPrompt(run, { signal: undefined, promptMs: 20, cancelGraceMs: 10 }, hooks);
    const events = await collect(run.events());
    dispose();
    expect(events).toEqual([
      { type: "error", code: "timeout", message: "Prompt timed out after 20 ms" },
    ]);
    expect(calls).toEqual(["kill"]);
  });

  it("clears its timers on dispose, so nothing fires afterwards", async () => {
    const run = new PromptRun();
    const { calls, hooks } = recorder();
    const dispose = watchPrompt(run, { signal: undefined, promptMs: 20, cancelGraceMs: 10 }, hooks);
    dispose();
    await sleep(50);
    expect(calls).toEqual([]);
    expect(run.isSettled).toBe(false);
  });
});

describe("watchPrompt abort", () => {
  it("turns an abort into a cancel, then ends as cancelled after the grace period", async () => {
    const controller = new AbortController();
    const run = new PromptRun();
    const { calls, hooks } = recorder();
    const dispose = watchPrompt(
      run,
      { signal: controller.signal, promptMs: 1000, cancelGraceMs: 20 },
      hooks,
    );
    controller.abort();
    const events = await collect(run.events());
    dispose();
    expect(events).toEqual([{ type: "done", stopReason: "cancelled" }]);
    expect(calls).toEqual(["cancel", "kill"]);
  });

  it("does not kill the transport when the agent settles within the grace period", async () => {
    const controller = new AbortController();
    const run = new PromptRun();
    const { calls, hooks } = recorder();
    const dispose = watchPrompt(
      run,
      { signal: controller.signal, promptMs: 1000, cancelGraceMs: 30 },
      hooks,
    );
    controller.abort();
    run.finish({ type: "done", stopReason: "cancelled" });
    await collect(run.events());
    dispose();
    await sleep(60);
    expect(calls).toEqual(["cancel"]);
  });

  it("treats a signal that is already aborted as an immediate cancel", async () => {
    const controller = new AbortController();
    controller.abort();
    const run = new PromptRun();
    const { calls, hooks } = recorder();
    const dispose = watchPrompt(
      run,
      { signal: controller.signal, promptMs: 1000, cancelGraceMs: 10 },
      hooks,
    );
    const events = await collect(run.events());
    dispose();
    expect(events).toEqual([{ type: "done", stopReason: "cancelled" }]);
    expect(calls).toEqual(["cancel", "kill"]);
  });
});

describe("watchPrompt abort — after dispose", () => {
  it("stops listening for the abort once disposed", async () => {
    const controller = new AbortController();
    const run = new PromptRun();
    const { calls, hooks } = recorder();
    const dispose = watchPrompt(
      run,
      { signal: controller.signal, promptMs: 1000, cancelGraceMs: 10 },
      hooks,
    );
    dispose();
    controller.abort();
    await sleep(30);
    expect(calls).toEqual([]);
  });
});
