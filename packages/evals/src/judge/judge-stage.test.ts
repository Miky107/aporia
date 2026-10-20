import type { GraderId } from "../graders/ids";
import { describe, expect, it, vi } from "vitest";
import { offlineMeta, type ExecOutcome } from "../domain/exec";
import { withOracle, type TaskExecutor, type TaskInput } from "../runners/l1/task-executor";
import { withJudge, requestOf } from "./judge-stage";

const task = (graders: readonly GraderId[]): TaskInput =>
  withOracle({ caseId: "c/1", task: "t", input: { lang: "es" }, context: {}, graders }, { answer: "42" });
const inner = (output: unknown): TaskExecutor => ({ name: "inner", execute: () => Promise.resolve<ExecOutcome>({ output, meta: offlineMeta("runtime") }) });
const signal = new AbortController().signal;
const good = { pass: true, score: 1, rationale: "fine", rubricVersion: 1 };

describe("requestOf", () => {
  it("shows the judge the oracle and the case language", () => {
    expect(requestOf(task(["judge"]), { say: "hi" })).toMatchObject({ caseId: "c/1", lang: "es", oracle: { answer: "42" }, actual: { say: "hi" } });
  });
});

describe("withJudge", () => {
  it("stores the verdict in meta.judge for a case that lists judge", async () => {
    const judge = vi.fn().mockResolvedValue(good);
    const outcome = await withJudge(inner({ say: "x" }), judge).execute(task(["judge"]), signal);
    expect(outcome.meta.judge).toEqual(good);
    expect(outcome.output).toEqual({ say: "x" });
  });

  it("does not call the judge for other cases", async () => {
    const judge = vi.fn();
    const outcome = await withJudge(inner({}), judge).execute(task(["field-match"]), signal);
    expect(judge).not.toHaveBeenCalled();
    expect(outcome.meta.judge).toBeUndefined();
  });

  it("turns a failing judge call into a failing verdict", async () => {
    const outcome = await withJudge(inner({}), () => Promise.reject(new Error("boom"))).execute(task(["judge"]), signal);
    expect(outcome.meta.judge).toMatchObject({ pass: false, score: 0 });
    expect(outcome.meta.judge?.rationale).toContain("boom");
  });

  it("skips outputs that are already execution errors", async () => {
    const judge = vi.fn();
    const outcome = await withJudge(inner({ error: "x" }), judge).execute(task(["judge"]), signal);
    expect(judge).not.toHaveBeenCalled();
    expect(outcome.meta.judge).toBeUndefined();
  });
});
