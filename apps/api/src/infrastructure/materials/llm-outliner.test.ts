import type {
  MaterialOutline as GeneratedOutline,
  MaterialOutlineInput,
} from "@aporia/core/generated";
import type { InvocationRecord, TaskDefinition, TaskResult } from "@aporia/model-runtime";
import { describe, expect, it, vi } from "vitest";
import {
  clip,
  createLlmOutliner,
  nestHeadings,
  OUTLINE_LIMITS,
  toTaskInput,
  type RunOutlineTask,
} from "./llm-outliner.js";

const TASK = { marker: "material.outline" } as unknown as TaskDefinition<
  MaterialOutlineInput,
  GeneratedOutline
>;
const INVOCATION = {} as InvocationRecord;
const MATERIAL = {
  title: "Notes",
  kind: "markdown" as const,
  headings: ["A", "B"],
  excerpt: "Text.",
};

const ok = (output: GeneratedOutline): TaskResult<GeneratedOutline> => ({
  ok: true,
  output,
  invocation: INVOCATION,
  degraded: false,
  cached: false,
});
const failed = (): TaskResult<GeneratedOutline> => ({
  ok: false,
  error: { kind: "invalid_output", causes: [] },
  invocation: INVOCATION,
  committed: false,
});

function runReturning(result: TaskResult<GeneratedOutline>) {
  return vi.fn<RunOutlineTask>().mockResolvedValue(result);
}

describe("createLlmOutliner", () => {
  it("returns the summary and the nested outline of a successful run", async () => {
    const run = runReturning(
      ok({
        summary: "Notes on A and B.",
        outline: [
          { title: "A", level: 1 },
          { title: "A1", level: 2 },
          { title: "A1a", level: 3 },
          { title: "B", level: 1 },
        ],
      }),
    );
    const outliner = createLlmOutliner({ task: TASK, run });

    const result = await outliner.outline(MATERIAL);

    expect(result.summary).toBe("Notes on A and B.");
    expect(result.outline).toEqual([
      { title: "A", children: [{ title: "A1", children: [{ title: "A1a", children: [] }] }] },
      { title: "B", children: [] },
    ]);
  });

  it("keeps a null summary from the task", async () => {
    const outliner = createLlmOutliner({
      task: TASK,
      run: runReturning(ok({ summary: null, outline: [] })),
    });

    expect(await outliner.outline(MATERIAL)).toEqual({ summary: null, outline: [] });
  });

  it("resolves to an empty outline when the task fails", async () => {
    const outliner = createLlmOutliner({ task: TASK, run: runReturning(failed()) });

    expect(await outliner.outline(MATERIAL)).toEqual({ summary: null, outline: [] });
  });
});

describe("createLlmOutliner, failures and cancellation", () => {
  it("propagates exceptions thrown by run", async () => {
    const run = vi.fn<RunOutlineTask>().mockRejectedValue(new Error("boom"));
    const outliner = createLlmOutliner({ task: TASK, run });

    await expect(outliner.outline(MATERIAL)).rejects.toThrow("boom");
  });

  it("rejects when the signal is aborted and the run did not succeed", async () => {
    const controller = new AbortController();
    controller.abort();
    const outliner = createLlmOutliner({ task: TASK, run: runReturning(failed()) });

    await expect(outliner.outline(MATERIAL, controller.signal)).rejects.toThrow(
      "material.outline aborted",
    );
  });

  it("passes the task, the caller's signal and the capped input to run", async () => {
    const run = runReturning(ok({ summary: null, outline: [] }));
    const outliner = createLlmOutliner({ task: TASK, run });
    const controller = new AbortController();
    const material = {
      title: "T".repeat(300),
      kind: "pdf" as const,
      headings: Array.from({ length: 250 }, () => "H".repeat(300)),
      excerpt: "e".repeat(3000),
    };

    await outliner.outline(material, controller.signal);

    expect(run).toHaveBeenCalledTimes(1);
    const [task, input, signal] = run.mock.calls[0] ?? [];
    expect(task).toBe(TASK);
    expect(signal).toBe(controller.signal);
    expect(input?.title).toHaveLength(OUTLINE_LIMITS.title);
    expect(input?.headings).toHaveLength(OUTLINE_LIMITS.headings);
    expect(input?.headings.every((heading) => heading.length === OUTLINE_LIMITS.heading)).toBe(
      true,
    );
    expect(input?.excerpt).toHaveLength(OUTLINE_LIMITS.excerpt);
  });

  it("passes a live, unaborted signal to run when the caller gives none", async () => {
    const run = runReturning(ok({ summary: null, outline: [] }));
    await createLlmOutliner({ task: TASK, run }).outline(MATERIAL);

    const signal = run.mock.calls[0]?.[2];
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });
});

describe("toTaskInput", () => {
  it("drops blank headings and trims the rest", () => {
    const input = toTaskInput({
      title: " Notes ",
      kind: "text",
      headings: ["  Intro  ", "   ", ""],
      excerpt: "",
    });

    expect(input).toEqual({ title: "Notes", kind: "text", headings: ["Intro"], excerpt: "" });
  });
});

describe("clip", () => {
  it("returns text within the limit unchanged", () => {
    expect(clip("short", 10)).toBe("short");
  });

  it("does not leave a lone high surrogate at the cut", () => {
    expect(clip(`${"a".repeat(199)}\u{1F600}`, 200)).toBe("a".repeat(199));
  });
});

describe("nestHeadings", () => {
  it("nests a level that skips steps under the nearest open ancestor", () => {
    const tree = nestHeadings([
      { title: "X", level: 1 },
      { title: "Y", level: 3 },
      { title: "Z", level: 2 },
    ]);

    expect(tree).toEqual([
      {
        title: "X",
        children: [
          { title: "Y", children: [] },
          { title: "Z", children: [] },
        ],
      },
    ]);
  });

  it("makes a heading with no earlier ancestor a root", () => {
    const tree = nestHeadings([
      { title: "P", level: 2 },
      { title: "Q", level: 1 },
    ]);

    expect(tree).toEqual([
      { title: "P", children: [] },
      { title: "Q", children: [] },
    ]);
  });
});
