import { describe, expect, it } from "vitest";
import { parseReplayArgs, ReplayUsageError } from "./args.js";

const OWNER = ["--owner", "learner-1"];

describe("parseReplayArgs", () => {
  it("reads the session and owner and replays the whole session on recorded AI by default", () => {
    expect(parseReplayArgs(["s-1", ...OWNER])).toEqual({
      sessionId: "s-1",
      owner: "learner-1",
      until: undefined,
      ai: "recorded",
    });
  });

  it.each([
    ["turn3", 3],
    ["3", 3],
    ["Turn12", 12],
  ])("reads --until %s as turn %i", (raw, turns) => {
    expect(parseReplayArgs(["s-1", ...OWNER, "--until", raw])).toMatchObject({ until: turns });
  });

  it("selects live AI with --live-ai and accepts --recorded-ai explicitly", () => {
    expect(parseReplayArgs(["s-1", ...OWNER, "--live-ai"])).toMatchObject({ ai: "live" });
    expect(parseReplayArgs(["s-1", ...OWNER, "--recorded-ai"])).toMatchObject({ ai: "recorded" });
  });

  it("trims the session id and the owner", () => {
    expect(parseReplayArgs(["  s-1 ", "--owner", " learner-1 "])).toMatchObject({
      sessionId: "s-1",
      owner: "learner-1",
    });
  });

  it("returns help for --help and -h, even without a session", () => {
    expect(parseReplayArgs(["--help"])).toBe("help");
    expect(parseReplayArgs(["-h"])).toBe("help");
  });

  it("rejects a missing or blank session id", () => {
    expect(() => parseReplayArgs([...OWNER])).toThrow(ReplayUsageError);
    expect(() => parseReplayArgs(["   ", ...OWNER])).toThrow(/session id is required/u);
  });

  it("rejects an extra positional argument", () => {
    expect(() => parseReplayArgs(["s-1", "s-2", ...OWNER])).toThrow(/unexpected argument "s-2"/u);
  });

  it("requires a non-blank owner", () => {
    expect(() => parseReplayArgs(["s-1"])).toThrow(/--owner <learnerId> is required/u);
    expect(() => parseReplayArgs(["s-1", "--owner", "  "])).toThrow(
      /--owner <learnerId> is required/u,
    );
  });

  it("rejects --recorded-ai combined with --live-ai", () => {
    expect(() => parseReplayArgs(["s-1", ...OWNER, "--recorded-ai", "--live-ai"])).toThrow(
      /cannot be combined/u,
    );
  });

  it.each(["turn0", "abc", "turnx", "-1"])("rejects --until %s", (raw) => {
    expect(() => parseReplayArgs(["s-1", ...OWNER, `--until=${raw}`])).toThrow(
      /--until expects turn<N>/u,
    );
  });

  it("rejects an unknown option and an option without its value", () => {
    expect(() => parseReplayArgs(["s-1", ...OWNER, "--bogus"])).toThrow(ReplayUsageError);
    expect(() => parseReplayArgs(["s-1", "--owner"])).toThrow(ReplayUsageError);
  });
});
