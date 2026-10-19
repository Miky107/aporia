import { describe, expect, it } from "vitest";
import { parseCommandLine } from "./args";

describe("parseCommandLine", () => {
  it("parses l0 with the defaults", () => {
    expect(parseCommandLine(["l0"])).toEqual({
      ok: true,
      options: {
        command: "l0",
        executor: undefined,
        threshold: 1,
        format: "markdown",
        contractsDir: undefined,
      },
    });
  });

  it("parses l1 with an executor, threshold, format and contracts folder", () => {
    const result = parseCommandLine(["l1", "--executor", "fixture", "--threshold", "0.8", "--format", "json", "--contracts", "/c"]);
    expect(result).toEqual({
      ok: true,
      options: { command: "l1", executor: "fixture", threshold: 0.8, format: "json", contractsDir: "/c" },
    });
  });

  it("parses l2 with no executor", () => {
    expect(parseCommandLine(["l2"])).toMatchObject({ ok: true, options: { command: "l2" } });
  });

  it("rejects a missing or unknown command", () => {
    expect(parseCommandLine([])).toEqual({ ok: false, error: "unknown or missing command: (none)" });
    expect(parseCommandLine(["l9"])).toEqual({ ok: false, error: "unknown or missing command: l9" });
  });

  it("requires a known executor for l1", () => {
    expect(parseCommandLine(["l1"])).toEqual({
      ok: false,
      error: "l1 requires --executor, one of: fixture",
    });
    expect(parseCommandLine(["l1", "--executor", "live"]).ok).toBe(false);
  });

  it("restricts --executor and --threshold to l1", () => {
    expect(parseCommandLine(["l0", "--executor", "fixture"])).toEqual({
      ok: false,
      error: "--executor and --threshold apply to l1 only",
    });
    expect(parseCommandLine(["l2", "--threshold", "0.5"]).ok).toBe(false);
  });

  it("rejects a threshold outside 0..1 or not a number", () => {
    expect(parseCommandLine(["l1", "--executor", "fixture", "--threshold", "2"]).ok).toBe(false);
    expect(parseCommandLine(["l1", "--executor", "fixture", "--threshold", "abc"]).ok).toBe(false);
    expect(parseCommandLine(["l1", "--executor", "fixture", "--threshold", "0"]).ok).toBe(true);
  });

  it("rejects an unknown format", () => {
    expect(parseCommandLine(["l0", "--format", "xml"])).toEqual({
      ok: false,
      error: "--format must be markdown or json, got xml",
    });
  });

  it("rejects unknown flags", () => {
    const result = parseCommandLine(["l0", "--bogus"]);
    expect(result.ok).toBe(false);
  });
});
