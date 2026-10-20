import { describe, expect, it } from "vitest";
import { offlineMeta } from "../../domain/exec";
import { gradeExpectations } from "./grade-case";

const SCHEMA = {
  type: "object",
  properties: { intent: { type: "string", enum: ["prediction"] } },
  required: ["intent"],
};

describe("gradeExpectations", () => {
  it("passes when every grader passes and every key is covered", () => {
    const result = gradeExpectations(
      "case/a",
      { expect: { intent: "prediction" }, graders: ["field-match"] },
      { intent: "prediction" },
    );
    expect(result).toMatchObject({ id: "case/a", pass: true, score: 1, details: "ok" });
  });

  it("fails and names the grader that failed", () => {
    const result = gradeExpectations(
      "case/a",
      { expect: { intent: "prediction" }, graders: ["field-match"] },
      { intent: "question" },
    );
    expect(result.pass).toBe(false);
    expect(result.details).toContain("field-match:");
  });

  it("scores ungraded keys as zero and fails the case", () => {
    const result = gradeExpectations(
      "case/a",
      { expect: { intent: "prediction", extra: [1] }, graders: ["field-match"] },
      { intent: "prediction", extra: [1] },
    );
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
    expect(result.details).toBe("expect.extra is not graded by any listed grader");
  });

  it("grades the schema against the output schema when one is given", () => {
    const result = gradeExpectations("case/s", { expect: {}, graders: ["schema"] }, { intent: "prediction" }, { outputSchema: SCHEMA });
    expect(result.pass).toBe(true);
  });

  it("fails the schema grader when no output schema is available", () => {
    const result = gradeExpectations("case/s", { expect: {}, graders: ["schema"] }, {});
    expect(result.pass).toBe(false);
    expect(result.details).toBe("schema: schema expects an output schema for the task");
  });

  it("averages the sub-scores of the graders", () => {
    const result = gradeExpectations(
      "case/m",
      { expect: { intent: "prediction", confidence: { max: 0.5 } }, graders: ["field-match", "range"] },
      { intent: "question", confidence: 0.4 },
    );
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
  });

  it("passes trivially with no graders and no expectations", () => {
    expect(gradeExpectations("case/none", { expect: {}, graders: [] }, {})).toMatchObject({
      id: "case/none",
      pass: true,
      score: 1,
      details: "ok",
    });
  });
});

describe("gradeExpectations with context", () => {
  it("passes case tags to graders so policy:<id> tags select the checks", () => {
    const evalCase = { expect: {}, graders: ["policy"] as const };
    const bad = gradeExpectations("case/p", evalCase, { strategyId: "worked_example" }, { tags: ["policy:nope"] });
    expect(bad.pass).toBe(false);
    const good = gradeExpectations("case/p", evalCase, { strategyId: "worked_example" }, { tags: ["policy:first_session"] });
    expect(good.pass).toBe(true);
  });

  it("grades event expectations from meta.events", () => {
    const evalCase = { expect: { events: { emitted: ["a"], absent: ["b"] } }, graders: ["event-emitted", "event-absent"] as const };
    const meta = { ...offlineMeta("fixture"), events: ["a"] };
    expect(gradeExpectations("case/e", evalCase, {}, { meta }).pass).toBe(true);
    expect(gradeExpectations("case/e", evalCase, {}).pass).toBe(false);
  });
});
