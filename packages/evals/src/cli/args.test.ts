import { describe, expect, it } from "vitest";
import { parseCommandLine } from "./args";

describe("parseCommandLine", () => {
  it("parses l0 with the defaults", () => {
    expect(parseCommandLine(["--level", "l0"])).toEqual({
      ok: true,
      options: {
        level: "l0",
        executor: "fixture",
        suites: [],
        tags: [],
        tasks: [],
        sessions: [],
        threshold: undefined,
        format: "markdown",
        contractsDir: undefined,
        out: undefined,
      },
    });
  });

  it("strips the separator that pnpm forwards", () => {
    expect(parseCommandLine(["--", "--level", "l1", "--executor", "replay"])).toMatchObject({
      ok: true,
      options: { level: "l1", executor: "replay" },
    });
  });

  it("accepts repeatable and comma-separated selectors", () => {
    const result = parseCommandLine(["--level", "l1", "--suite", "a,b", "--suite", "c", "--tags", "x", "--task", "t"]);
    expect(result).toMatchObject({ ok: true, options: { suites: ["a", "b", "c"], tags: ["x"], tasks: ["t"] } });
  });

  it("parses threshold, format, contracts and out", () => {
    const result = parseCommandLine(["--level", "l1", "--threshold", "0.8", "--format", "json", "--contracts", "/c", "--out", "/o"]);
    expect(result).toMatchObject({ ok: true, options: { threshold: 0.8, format: "json", contractsDir: "/c", out: "/o" } });
  });

  it("rejects a missing or unknown level", () => {
    expect(parseCommandLine([]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l9"]).ok).toBe(false);
  });

  it("rejects an unknown executor, format or threshold", () => {
    expect(parseCommandLine(["--level", "l1", "--executor", "live"]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l1", "--format", "xml"]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l1", "--threshold", "2"]).ok).toBe(false);
  });

  it("rejects options that do not apply to the level", () => {
    expect(parseCommandLine(["--level", "l0", "--executor", "runtime"]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l2", "--suite", "a"]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l1", "--session", "s"]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l2", "--session", "s"]).ok).toBe(true);
  });

  it("rejects positionals and unknown flags", () => {
    expect(parseCommandLine(["l0"]).ok).toBe(false);
    expect(parseCommandLine(["--level", "l0", "--bogus"]).ok).toBe(false);
  });
});
