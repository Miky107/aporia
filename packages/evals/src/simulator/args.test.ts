import { describe, expect, it } from "vitest";
import { parseSimulateArgs } from "./args";

describe("parseSimulateArgs", () => {
  it("reads N and M, with the defaults for seed and profile", () => {
    expect(parseSimulateArgs(["--personas", "2", "--turns", "3"])).toEqual({
      ok: true,
      options: {
        personas: 2,
        turns: 3,
        seed: 1,
        profile: "scripted",
        goals: undefined,
        out: undefined,
      },
    });
  });

  it("reads every optional flag", () => {
    expect(
      parseSimulateArgs([
        "--personas",
        "4",
        "--turns",
        "5",
        "--seed",
        "0",
        "--profile",
        "local",
        "--goals",
        "g.yaml",
        "--out",
        "o",
      ]),
    ).toEqual({
      ok: true,
      options: { personas: 4, turns: 5, seed: 0, profile: "local", goals: "g.yaml", out: "o" },
    });
  });

  it("ignores a leading -- from pnpm", () => {
    expect(parseSimulateArgs(["--", "--personas", "1", "--turns", "1"])).toMatchObject({
      ok: true,
      options: { personas: 1, turns: 1 },
    });
  });
});

describe("parseSimulateArgs validation", () => {
  it("requires N and M, each at least 1", () => {
    const missing = parseSimulateArgs(["--turns", "2"]);
    expect(missing).toEqual({ ok: false, error: "--personas is required" });
    expect(parseSimulateArgs(["--personas", "1", "--turns", "0"])).toMatchObject({
      ok: false,
      error: "--turns must be a whole number of at least 1",
    });
  });

  it("rejects a seed that is not a whole number", () => {
    expect(parseSimulateArgs(["--personas", "1", "--turns", "1", "--seed", "1.5"])).toMatchObject({
      ok: false,
    });
  });

  it("rejects an unknown profile and an unknown flag", () => {
    expect(
      parseSimulateArgs(["--personas", "1", "--turns", "1", "--profile", "live"]),
    ).toMatchObject({ ok: false });
    expect(parseSimulateArgs(["--personas", "1", "--turns", "1", "--bogus", "x"])).toMatchObject({
      ok: false,
    });
  });
});
