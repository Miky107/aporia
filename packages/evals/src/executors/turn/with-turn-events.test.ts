import type { GraderId } from "../../graders/ids";
import { describe, expect, it, vi } from "vitest";
import { offlineMeta, type ExecOutcome } from "../../domain/exec";
import type { TaskExecutor, TaskInput } from "../../runners/l1/task-executor";
import { createScriptedTurnRunner } from "./scripted-turn";
import { needsTurnEvents, withTurnEvents } from "./with-turn-events";

const signal = new AbortController().signal;
const interpretation = { intent: "meta", confidence: 0.9 };
const inner: TaskExecutor = { name: "fx", execute: () => Promise.resolve<ExecOutcome>({ output: interpretation, meta: offlineMeta("fixture") }) };
const task = (graders: readonly GraderId[]): TaskInput => ({
  caseId: "interpret.utterance/x",
  task: "interpret.utterance",
  input: { clientSeq: 1, modality: "text", lang: "en", text: "why is the sky blue?" },
  context: {},
  graders,
});

describe("needsTurnEvents", () => {
  it("is true only for cases listing an event grader", () => {
    expect(needsTurnEvents(["event-emitted"])).toBe(true);
    expect(needsTurnEvents(["event-absent", "schema"])).toBe(true);
    expect(needsTurnEvents(["schema"])).toBe(false);
    expect(needsTurnEvents(undefined)).toBe(false);
  });
});

describe("withTurnEvents", () => {
  it("passes other cases through without running the tutor", async () => {
    const runTurn = vi.fn();
    const outcome = await withTurnEvents(inner, runTurn).execute(task(["schema"]), signal);
    expect(runTurn).not.toHaveBeenCalled();
    expect(outcome.meta.events).toBeUndefined();
  });

  it("keeps the task output as actual and attaches the events the runner reports", async () => {
    const runTurn = vi.fn().mockResolvedValue(["turn.started", "turn.ended"]);
    const outcome = await withTurnEvents(inner, runTurn).execute(task(["event-emitted"]), signal);
    expect(outcome.output).toEqual(interpretation);
    expect(outcome.meta.events).toEqual(["turn.started", "turn.ended"]);
  });

  it("runs the real tutor loop on the scripted runtime and records what it emitted, in order", async () => {
    const outcome = await withTurnEvents(inner, createScriptedTurnRunner()).execute(task(["event-absent"]), signal);
    const events = outcome.meta.events ?? [];
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((name) => typeof name === "string")).toBe(true);
    expect(events).not.toContain("safety.escalated");
  });
});
