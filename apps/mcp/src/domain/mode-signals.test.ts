import { describe, expect, it } from "vitest";
import { DEFAULT_MODE, DEFAULT_MODE_NOTE, MODE_CUES } from "./mode-signals.js";
import { MODE_NAMES } from "./types.js";

describe("mode signals", () => {
  it("gives the Skill one cue per mode", () => {
    expect(MODE_CUES.map((c) => c.mode).sort()).toEqual([...MODE_NAMES].sort());
  });

  it("describes each mode by what it is for, with no quoted phrases", () => {
    for (const { cue } of MODE_CUES) expect(cue).not.toMatch(/["“”]/);
  });

  it("defaults to learn, the fallback the cues name, and says so", () => {
    expect(DEFAULT_MODE).toBe("learn");
    expect(DEFAULT_MODE_NOTE).toContain("defaulted to learn");
  });
});
