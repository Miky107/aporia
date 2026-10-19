import { describe, expect, it } from "vitest";
import { toMarkdown } from "./markdown";
import type { RunReport } from "./types";

describe("toMarkdown", () => {
  it("renders a heading, summary, table and notes", () => {
    const report: RunReport = {
      level: "l1",
      results: [
        { id: "case/a", pass: true, score: 1, details: "ok" },
        { id: "case/b", pass: false, score: 0.5, details: "a | b" },
      ],
      notes: ["executor: fixture"],
    };
    const text = toMarkdown(report);
    expect(text).toContain("## L1 task evals");
    expect(text).toContain("1/2 passed (50.0%)");
    expect(text).toContain("| case/a | PASS | 1.00 | ok |");
    expect(text).toContain("| case/b | FAIL | 0.50 | a \\| b |");
    expect(text).toContain("> executor: fixture");
  });

  it("names each level", () => {
    expect(toMarkdown({ level: "l0", results: [], notes: [] })).toContain("## L0 contracts");
    expect(toMarkdown({ level: "l2", results: [], notes: [] })).toContain("## L2 session evals");
  });
});
