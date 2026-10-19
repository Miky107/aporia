import { describe, expect, it } from "vitest";
import { EvalCaseSchema } from "./schema";

const VALID = {
  id: "interpret.utterance/hedge-es-001",
  task: "interpret.utterance",
  input: { text: "creo que sube" },
  expect: { intent: "prediction" },
  graders: ["field-match"],
};

describe("EvalCaseSchema", () => {
  it("accepts a well-formed case and fills defaults", () => {
    const parsed = EvalCaseSchema.parse(VALID);
    expect(parsed.tags).toEqual([]);
    expect(parsed.context).toEqual({});
  });

  it("rejects an id that does not look like <task>/<slug>", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, id: "no-slash" }).success).toBe(false);
  });

  it("rejects an id that does not start with the task", () => {
    const result = EvalCaseSchema.safeParse({ ...VALID, task: "other.task" });
    expect(result.success).toBe(false);
  });

  it("rejects unknown grader ids", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, graders: ["exact"] }).success).toBe(false);
  });

  it("requires at least one grader", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, graders: [] }).success).toBe(false);
  });

  it("rejects unknown top-level keys", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, extra: 1 }).success).toBe(false);
  });
});
