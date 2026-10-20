import { describe, expect, it } from "vitest";
import { offlineMeta } from "../domain/exec";
import { judgeNotes } from "./notes";

const caseOf = (id: string, graders: string[]) => ({ id, graders }) as never;
const result = (source: "fixture" | "runtime", judge?: object) => ({ meta: { ...offlineMeta(source), ...(judge ? { judge } : {}) } }) as never;

describe("judgeNotes", () => {
  it("notes judge cases that ran offline without a verdict", () => {
    expect(judgeNotes([caseOf("a", ["judge"]), caseOf("b", ["field-match"])], [result("fixture"), result("fixture")])).toEqual(["judge: no verdict (offline): a"]);
  });

  it("stays silent for runtime sources and for cases with a verdict", () => {
    expect(judgeNotes([caseOf("a", ["judge"])], [result("runtime")])).toEqual([]);
    expect(judgeNotes([caseOf("a", ["judge"])], [result("fixture", { pass: true })])).toEqual([]);
  });
});
