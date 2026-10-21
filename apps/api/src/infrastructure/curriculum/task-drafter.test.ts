import { curriculumCompileTask, type CurriculumDraft } from "@aporia/tutor";
import { describe, expect, it, vi } from "vitest";
import type { CurriculumSourceInput } from "../../ports/curriculum.js";
import { createTaskCurriculumDrafter, type RunCurriculumTask } from "./task-drafter.js";

const SOURCE: CurriculumSourceInput = {
  goal: "Understand calculus",
  lang: "es",
  outline: [
    { id: "m1#0", title: "Limits", order: 0 },
    { id: "m1#1", title: "Derivatives", order: 1 },
  ],
  document: "# Notes\nSummary.",
  existingKeys: ["limits"],
  materials: [{ id: "m1", version: "sha-m1" }],
};

const DRAFT: CurriculumDraft = {
  concepts: [
    { key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["m1#0"] },
    { key: "derivatives", title: "Derivatives", summary: "Rate of change", sectionIds: ["m1#1"] },
  ],
  prerequisites: [{ from: "derivatives", to: "limits", confidence: 0.9 }],
  representations: [],
};

describe("createTaskCurriculumDrafter", () => {
  it("runs curriculum.compile with the compiler input and returns the draft", async () => {
    const run = vi.fn<RunCurriculumTask>(() => Promise.resolve({ ok: true, output: DRAFT }));
    const drafter = createTaskCurriculumDrafter({ task: curriculumCompileTask, run });
    const signal = new AbortController().signal;

    await expect(drafter.draft(SOURCE, signal)).resolves.toEqual(DRAFT);
    expect(run).toHaveBeenCalledWith(
      curriculumCompileTask,
      {
        goal: "Understand calculus",
        lang: "es",
        outline: [
          { id: "m1#0", title: "Limits" },
          { id: "m1#1", title: "Derivatives" },
        ],
        document: "# Notes\nSummary.",
        existingKeys: ["limits"],
      },
      signal,
    );
  });

  it("gives the run its own signal when the caller passes none", async () => {
    const run = vi.fn<RunCurriculumTask>(() => Promise.resolve({ ok: true, output: DRAFT }));
    const drafter = createTaskCurriculumDrafter({ task: curriculumCompileTask, run });

    await drafter.draft(SOURCE);

    expect(run.mock.calls[0]?.[2]).toBeInstanceOf(AbortSignal);
  });

  it("throws with the task error kind when the run fails, so the job can retry", async () => {
    const run = vi.fn<RunCurriculumTask>(() =>
      Promise.resolve({ ok: false, error: { kind: "invalid_output" } }),
    );
    const drafter = createTaskCurriculumDrafter({ task: curriculumCompileTask, run });

    await expect(drafter.draft(SOURCE)).rejects.toThrow(
      "curriculum.compile failed: invalid_output",
    );
  });
});
