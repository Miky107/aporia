import { describe, expect, it } from "vitest";
import { toJson } from "./json";
import type { RunReport } from "./types";

describe("toJson", () => {
  it("serializes the report with a summary and a trailing newline", () => {
    const report: RunReport = {
      level: "l0",
      results: [{ id: "a", pass: true, score: 1, details: "ok" }],
      notes: ["note"],
    };
    const parsed = JSON.parse(toJson(report)) as Record<string, unknown>;
    expect(parsed["level"]).toBe("l0");
    expect(parsed["summary"]).toMatchObject({ total: 1, passed: 1, failed: 0, passRate: 1, level: "l0", gatesPassed: true });
    expect(toJson(report).endsWith("\n")).toBe(true);
  });
});
