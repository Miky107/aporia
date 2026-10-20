import { describe, expect, it } from "vitest";
import { offlineMeta, type ExecJudge } from "../domain/exec";
import { gradeJudge } from "./judge";

const verdict = (over: Partial<ExecJudge> = {}): ExecJudge => ({ pass: true, score: 0.9, rationale: "ok", rubricVersion: 1, ...over });

describe("gradeJudge", () => {
  it("passes with a note when an offline source has no verdict", () => {
    const result = gradeJudge({}, {}, { meta: offlineMeta("fixture") });
    expect(result).toMatchObject({ pass: true, details: "judge: no verdict (offline)" });
  });

  it("fails when a runtime run has no verdict", () => {
    expect(gradeJudge({}, {}, { meta: offlineMeta("runtime") })).toMatchObject({ pass: false, ruleIds: ["judge.rubric"] });
  });

  it("reports the verdict from meta.judge", () => {
    const pass = gradeJudge({}, {}, { meta: { ...offlineMeta("runtime"), judge: verdict() } });
    expect(pass).toMatchObject({ pass: true, score: 0.9 });
    const fail = gradeJudge({}, {}, { meta: { ...offlineMeta("runtime"), judge: verdict({ pass: false, score: 0.2, rationale: "gives the answer" }) } });
    expect(fail).toMatchObject({ pass: false, ruleIds: ["judge.rubric"] });
    expect(fail.details).toContain("gives the answer");
  });
});
