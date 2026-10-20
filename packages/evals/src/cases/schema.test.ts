import { describe, expect, it } from "vitest";
import { DEFAULT_PROVENANCE, EvalCaseSchema } from "./schema";

const VALID = {
  id: "interpret.utterance/hedge-en-001",
  task: "interpret.utterance",
  tags: ["lang:en"],
  input: { text: "I think it goes up" },
  expect: { intent: "prediction" },
  graders: ["field-match"],
};

describe("EvalCaseSchema", () => {
  it("accepts a well-formed case and fills the v2 defaults", () => {
    const parsed = EvalCaseSchema.parse(VALID);
    expect(parsed.context).toEqual({});
    expect(parsed.rev).toBe(1);
    expect(parsed.split).toBe("gate");
    expect(parsed.repeat).toBe(1);
    expect(parsed.oracle).toBeUndefined();
    expect(parsed.provenance).toEqual(DEFAULT_PROVENANCE);
    expect(DEFAULT_PROVENANCE).toEqual({ source: "authored", author: "mcs", created: "2026-10-19" });
  });

  it("requires at least one tag, with or without a prefix", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, tags: [] }).success).toBe(false);
    const untagged: Record<string, unknown> = { ...VALID };
    delete untagged.tags;
    expect(EvalCaseSchema.safeParse(untagged).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, tags: ["lang:en", "kind:hedge"] }).success).toBe(true);
  });

  it("accepts deferred grader ids and rejects unknown ones", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, graders: ["schema", "expect", "scene-valid", "judge", "leakage-sem"] }).success).toBe(true);
    expect(EvalCaseSchema.safeParse({ ...VALID, graders: ["exact"] }).success).toBe(false);
  });

  it("rejects an id that does not look like <task>/<slug>", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, id: "no-slash" }).success).toBe(false);
  });

  it("rejects an id that does not start with the task", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, task: "other.task" }).success).toBe(false);
  });

  it("requires at least one grader", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, graders: [] }).success).toBe(false);
  });

  it("rejects unknown top-level keys", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, extra: 1 }).success).toBe(false);
  });

  it("validates split, rev and repeat ranges", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, split: "holdout" }).success).toBe(true);
    expect(EvalCaseSchema.safeParse({ ...VALID, split: "train" }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, rev: 0 }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, repeat: 11 }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, repeat: 10 }).success).toBe(true);
  });

  it("keeps the oracle when given", () => {
    expect(EvalCaseSchema.parse({ ...VALID, oracle: { answer: "up" } }).oracle).toEqual({ answer: "up" });
  });
});

describe("EvalCaseSchema provenance", () => {
  const provenance = { source: "authored", author: "mcs", created: "2026-10-19" };

  it("requires a reason once rev is above 1", () => {
    const missing = EvalCaseSchema.safeParse({ ...VALID, rev: 2, provenance });
    expect(missing.success).toBe(false);
    expect(JSON.stringify(missing.error?.issues)).toContain("provenance.reason is required");
    expect(EvalCaseSchema.safeParse({ ...VALID, rev: 2 }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, rev: 2, provenance: { ...provenance, reason: "tightened" } }).success).toBe(true);
  });

  it("rejects unknown sources, malformed dates and extra keys", () => {
    expect(EvalCaseSchema.safeParse({ ...VALID, provenance: { ...provenance, source: "scraped" } }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, provenance: { ...provenance, created: "19/10/2026" } }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, provenance: { ...provenance, created: "2026-13-45" } }).success).toBe(false);
    expect(EvalCaseSchema.safeParse({ ...VALID, provenance: { ...provenance, who: "me" } }).success).toBe(false);
  });
});
